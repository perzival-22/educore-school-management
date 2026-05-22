import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/database.js';
import {
  asyncHandler,
  UnauthorizedError,
  ValidationError,
  NotFoundError,
  ForbiddenError,
  ConflictError,
} from '../middleware/errorHandler.js';
import { authenticate, authorize, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import logger from '../utils/logger.js';
import { writeAuditLog, AuditAction } from '../utils/auditLog.js';
import { UserRole } from '../types/express.js';

const router = Router();

// ============================================================================
// ZOD SCHEMAS
// ============================================================================

const createAdmissionSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER'] as const),
  dateOfBirth: z.string().datetime('Invalid date of birth'),
  guardianName: z.string().min(1, 'Guardian name is required'),
  guardianPhone: z.string().min(1, 'Guardian phone is required'),
  guardianEmail: z.string().email('Invalid guardian email'),
  classAppliedFor: z.string().min(1, 'Class applied for is required'),
});

const updateAdmissionSchema = z.object({
  status: z.enum(['INQUIRY', 'DOCUMENTS_PENDING', 'APPROVED', 'ENROLLED', 'WITHDRAWN', 'REJECTED'] as const).optional(),
  notes: z.string().optional().nullable(),
});

const enrollAdmissionSchema = z.object({
  currentClassId: z.string().min(1, 'Class ID is required'),
  academicYearId: z.string().min(1, 'Academic year ID is required'),
});

const listAdmissionsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  status: z.string().optional(),
  search: z.string().optional(),
});

const admissionIdParamSchema = z.object({
  id: z.string().min(1, 'Admission ID is required'),
});

type CreateAdmissionRequest = z.infer<typeof createAdmissionSchema>;
type UpdateAdmissionRequest = z.infer<typeof updateAdmissionSchema>;
type EnrollAdmissionRequest = z.infer<typeof enrollAdmissionSchema>;
type ListAdmissionsQuery = z.infer<typeof listAdmissionsQuerySchema>;

// ============================================================================
// MIDDLEWARE
// ============================================================================

const requireSchoolAuth = (req: Request, res: Response, next: Function) => {
  if (!req.user) {
    return next(new UnauthorizedError('User not authenticated'));
  }
  if (!req.user.schoolId) {
    return next(new ForbiddenError('You must belong to a school to access this resource'));
  }
  next();
};

// ============================================================================
// ROUTES
// ============================================================================

/**
 * GET /api/admissions
 * List admissions with status filter, search, pagination
 * Requires: auth, REGISTRAR, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.get(
  '/',
  authenticate,
  requireAuth,
  authorize(UserRole.REGISTRAR, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ query: listAdmissionsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListAdmissionsQuery).page || 1;
    const limit = (req.query as unknown as ListAdmissionsQuery).limit || 10;
    const status = (req.query as unknown as ListAdmissionsQuery).status;
    const search = (req.query as unknown as ListAdmissionsQuery).search || '';

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
    };

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { guardianEmail: { contains: search, mode: 'insensitive' } },
        { guardianPhone: { contains: search, mode: 'insensitive' } },
      ];
    }

    const total = await prisma.admission.count({ where });

    const admissions = await prisma.admission.findMany({
      where,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        gender: true,
        dateOfBirth: true,
        guardianName: true,
        guardianEmail: true,
        guardianPhone: true,
        classAppliedFor: true,
        status: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
        processedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    });

    res.status(200).json({
      success: true,
      data: {
        admissions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  }),
);

/**
 * GET /api/admissions/:id
 * Get admission details
 * Requires: auth, REGISTRAR, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  authorize(UserRole.REGISTRAR, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: admissionIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const admission = await prisma.admission.findUnique({
      where: { id },
      include: {
        school: {
          select: {
            id: true,
            name: true,
          },
        },
        processedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!admission) {
      throw new NotFoundError('Admission not found');
    }

    if (admission.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this admission');
    }

    res.status(200).json({
      success: true,
      data: admission,
    });
  }),
);

/**
 * POST /api/admissions
 * Create admission inquiry
 * Requires: auth
 */
router.post(
  '/',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ body: createAdmissionSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateAdmissionRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const {
      firstName,
      lastName,
      gender,
      dateOfBirth,
      guardianName,
      guardianPhone,
      guardianEmail,
      classAppliedFor,
    } = req.body;

    const admission = await prisma.admission.create({
      data: {
        schoolId: req.user.schoolId,
        firstName,
        lastName,
        gender,
        dateOfBirth: new Date(dateOfBirth),
        guardianName,
        guardianPhone,
        guardianEmail,
        classAppliedFor,
        status: 'INQUIRY',
      },
      include: {
        processedBy: true,
      },
    });

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Admission',
      entityId: admission.id,
      details: {
        name: `${firstName} ${lastName}`,
        classAppliedFor,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: admission,
    });
  }),
);

/**
 * PUT /api/admissions/:id
 * Update admission (change status, add notes)
 * Requires: auth, REGISTRAR, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.put(
  '/:id',
  authenticate,
  requireAuth,
  authorize(UserRole.REGISTRAR, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: admissionIdParamSchema, body: updateAdmissionSchema }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateAdmissionRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const { status, notes } = req.body;

    const admission = await prisma.admission.findUnique({
      where: { id },
    });

    if (!admission) {
      throw new NotFoundError('Admission not found');
    }

    if (admission.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this admission');
    }

    const updated = await prisma.admission.update({
      where: { id },
      data: {
        status: status || undefined,
        notes: notes !== undefined ? notes : undefined,
        processedByUserId: req.user.id,
      },
      include: {
        processedBy: true,
      },
    });

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'Admission',
      entityId: id,
      details: {
        status,
        notes,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      data: updated,
    });
  }),
);

/**
 * POST /api/admissions/:id/enroll
 * Convert approved admission to enrolled student
 * Creates student record, guardian, enrollment, fee account
 * Requires: auth, REGISTRAR, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/:id/enroll',
  authenticate,
  requireAuth,
  authorize(UserRole.REGISTRAR, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: admissionIdParamSchema, body: enrollAdmissionSchema }),
  asyncHandler(async (req: Request<{ id: string }, {}, EnrollAdmissionRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const schoolId = req.user.schoolId;
    const { id } = req.params;
    const { currentClassId, academicYearId } = req.body;

    const admission = await prisma.admission.findUnique({
      where: { id },
    });

    if (!admission) {
      throw new NotFoundError('Admission not found');
    }

    if (admission.schoolId !== schoolId) {
      throw new ForbiddenError('You do not have access to this admission');
    }

    if (admission.status !== 'APPROVED') {
      throw new ValidationError('Admission must be approved before enrolling');
    }

    if (admission.studentId) {
      throw new ConflictError('This admission has already been enrolled');
    }

    // Verify class and academic year exist
    const classRecord = await prisma.class.findUnique({
      where: { id: currentClassId },
    });

    if (!classRecord || classRecord.schoolId !== schoolId) {
      throw new NotFoundError('Class not found');
    }

    const academicYear = await prisma.academicYear.findUnique({
      where: { id: academicYearId },
    });

    if (!academicYear || academicYear.schoolId !== schoolId) {
      throw new NotFoundError('Academic year not found');
    }

    // Start transaction
    const result = await prisma.$transaction(async (tx) => {
      // Generate admission number
      const existingStudents = await tx.student.findMany({
        where: { schoolId },
        select: { admissionNumber: true },
      });

      const nextNumber = existingStudents.length + 1;
      const admissionNumber = `STU-${schoolId.substring(0, 4).toUpperCase()}-${String(nextNumber).padStart(5, '0')}`;

      // Create student
      const student = await tx.student.create({
        data: {
          schoolId,
          admissionNumber,
          firstName: admission.firstName,
          lastName: admission.lastName,
          gender: admission.gender,
          dateOfBirth: admission.dateOfBirth,
          currentClassId,
          enrollmentStatus: 'ACTIVE',
        },
      });

      // Create guardian
      const guardian = await tx.guardian.create({
        data: {
          schoolId,
          firstName: admission.guardianName,
          lastName: '',
          relationship: 'PARENT',
          phone: admission.guardianPhone,
          email: admission.guardianEmail,
          address: null,
        },
      });

      // Link student to guardian
      await tx.studentGuardian.create({
        data: {
          studentId: student.id,
          guardianId: guardian.id,
          isPrimary: true,
        },
      });

      // Create enrollment
      const enrollment = await tx.enrollment.create({
        data: {
          studentId: student.id,
          classId: currentClassId,
          academicYearId,
          status: 'ACTIVE',
        },
      });

      // Get fee structure for this class/term to create fee account
      const feeStructures = await tx.feeStructure.findMany({
        where: {
          schoolId,
          academicYearId,
        },
        take: 1,
      });

      if (feeStructures.length > 0) {
        const feeStructure = feeStructures[0];
        await tx.studentFeeAccount.create({
          data: {
            studentId: student.id,
            academicYearId,
            termId: feeStructure.termId,
            expectedAmount: feeStructure.amount,
            balance: feeStructure.amount,
          },
        });
      }

      // Update admission
      await tx.admission.update({
        where: { id },
        data: {
          status: 'ENROLLED',
          studentId: student.id,
          processedByUserId: req.user!.id,
        },
      });

      return { student, enrollment, guardian };
    });

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.APPROVE,
      entity: 'Admission',
      entityId: id,
      details: {
        studentId: result.student.id,
        admissionNumber: result.student.admissionNumber,
        classId: currentClassId,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Student enrolled successfully',
      data: result,
    });
  }),
);

export default router;
