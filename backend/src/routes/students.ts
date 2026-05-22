import { Router, Request, Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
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

const createStudentSchema = z.object({
  admissionNumber: z.string().min(1, 'Admission number is required'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER'] as const),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  enrollmentStatus: z.enum(['ACTIVE', 'GRADUATED', 'TRANSFERRED', 'WITHDRAWN', 'SUSPENDED'] as const).optional(),
  feeCategory: z.string().optional().nullable(),
  medicalNotes: z.string().optional().nullable(),
  sports: z.array(z.string()).optional(),
  currentClassId: z.string().optional().nullable(),
  parentName: z.string().optional(),
  parentPhoneNumber: z.string().optional(),
  parentEmail: z.string().email('Invalid parent email').optional(),
  parentRelationship: z.string().optional(),
});

const updateStudentSchema = z.object({
  firstName: z.string().min(1, 'First name is required').optional(),
  lastName: z.string().min(1, 'Last name is required').optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER'] as const).optional(),
  dateOfBirth: z.string().min(1, 'Date of birth is required').optional(),
  enrollmentStatus: z.enum(['ACTIVE', 'GRADUATED', 'TRANSFERRED', 'WITHDRAWN', 'SUSPENDED'] as const).optional(),
  feeCategory: z.string().optional().nullable(),
  medicalNotes: z.string().optional().nullable(),
  sports: z.array(z.string()).optional(),
  currentClassId: z.string().optional().nullable(),
});

const listStudentsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  search: z.string().optional(),
  classId: z.string().optional(),
  enrollmentStatus: z.string().optional(),
  gender: z.string().optional(),
});

const dateRangeQuerySchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
});

const studentIdParamSchema = z.object({
  id: z.string().min(1, 'Student ID is required'),
});

type CreateStudentRequest = z.infer<typeof createStudentSchema>;
type UpdateStudentRequest = z.infer<typeof updateStudentSchema>;
type ListStudentsQuery = z.infer<typeof listStudentsQuerySchema>;
type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;

function generateTemporaryPassword(): string {
  return crypto.randomBytes(8).toString('hex').substring(0, 12);
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const [firstName = 'Parent', ...rest] = fullName.trim().split(/\s+/);
  return {
    firstName,
    lastName: rest.join(' ') || 'Guardian',
  };
}

// ============================================================================
// MIDDLEWARE
// ============================================================================

const requireSchoolAuth = (req: Request, res: Response, next: Function) => {
  if (!req.user) {
    return next(new UnauthorizedError('User not authenticated'));
  }
  // Students routes require school affiliation
  if (!req.user.schoolId) {
    return next(new ForbiddenError('You must belong to a school to access this resource'));
  }
  next();
};

// ============================================================================
// ROUTES
// ============================================================================

/**
 * GET /api/students
 * List students with pagination, search, and filters
 * Requires: auth, school affiliation
 */
router.get(
  '/',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ query: listStudentsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListStudentsQuery).page || 1;
    const limit = (req.query as unknown as ListStudentsQuery).limit || 10;
    const search = (req.query as unknown as ListStudentsQuery).search || '';
    const classId = (req.query as unknown as ListStudentsQuery).classId;
    const enrollmentStatus = (req.query as unknown as ListStudentsQuery).enrollmentStatus;
    const gender = (req.query as unknown as ListStudentsQuery).gender;

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
    };

    // Search by name or admission number
    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { admissionNumber: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Filter by class
    if (classId) {
      where.currentClassId = classId;
    }

    // Filter by enrollment status
    if (enrollmentStatus) {
      where.enrollmentStatus = enrollmentStatus;
    }

    // Filter by gender
    if (gender) {
      where.gender = gender;
    }

    // Get total count
    const total = await prisma.student.count({ where });

    // Get paginated students
    const students = await prisma.student.findMany({
      where,
      select: {
        id: true,
        admissionNumber: true,
        firstName: true,
        lastName: true,
        gender: true,
        dateOfBirth: true,
        enrollmentStatus: true,
        currentClass: {
          select: {
            id: true,
            name: true,
            level: true,
            stream: true,
          },
        },
        createdAt: true,
      },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: students,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  }),
);

/**
 * GET /api/students/:id
 * Get full student profile with all related data
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: studentIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const student = await prisma.student.findUnique({
      where: { id },
      include: {
        currentClass: {
          select: {
            id: true,
            name: true,
            level: true,
            stream: true,
            classTeacher: {
              select: {
                id: true,
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
              },
            },
          },
        },
        guardians: {
          include: {
            guardian: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                relationship: true,
                phone: true,
                email: true,
                address: true,
              },
            },
          },
        },
        enrollments: {
          include: {
            academicYear: {
              select: {
                id: true,
                name: true,
              },
            },
            class: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: { enrolledAt: 'desc' },
        },
        attendanceEntries: {
          include: {
            attendanceRecord: {
              select: {
                id: true,
                date: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        gradeItems: {
          include: {
            subject: {
              select: {
                id: true,
                name: true,
              },
            },
            term: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        studentFeeAccount: {
          include: {
            payments: {
              orderBy: { paidAt: 'desc' },
              take: 5,
            },
          },
        },
        riskFlags: {
          include: {
            reviewedBy: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
          orderBy: { flaggedAt: 'desc' },
        },
        comments: {
          include: {
            author: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    // Check school access
    if (student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const primaryGuardian =
      student.guardians.find((guardianLink) => guardianLink.isPrimary)?.guardian ??
      student.guardians[0]?.guardian;
    const latestEnrollment = student.enrollments[0];

    res.status(200).json({
      success: true,
      data: {
        ...student,
        status: student.enrollmentStatus,
        enrollmentDate: latestEnrollment?.enrolledAt ?? student.createdAt,
        parentName: primaryGuardian
          ? `${primaryGuardian.firstName} ${primaryGuardian.lastName}`.trim()
          : '',
        parentEmail: primaryGuardian?.email ?? '',
        parentPhoneNumber: primaryGuardian?.phone ?? '',
      },
    });
  }),
);

/**
 * POST /api/students
 * Create a new student
 * Requires: REGISTRAR, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/',
  authenticate,
  authorize('REGISTRAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({ body: createStudentSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateStudentRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const {
      admissionNumber,
      firstName,
      lastName,
      gender,
      dateOfBirth,
      enrollmentStatus,
      feeCategory,
      medicalNotes,
      sports,
      currentClassId,
      parentName,
      parentPhoneNumber,
      parentEmail,
      parentRelationship,
    } = req.body;

    // Check admission number uniqueness per school
    const existingStudent = await prisma.student.findUnique({
      where: {
        schoolId_admissionNumber: {
          schoolId: req.user.schoolId,
          admissionNumber,
        },
      },
    });

    if (existingStudent) {
      throw new ConflictError('Student with this admission number already exists in this school');
    }

    // If currentClassId is provided, verify it belongs to the same school
    if (currentClassId) {
      const classExists = await prisma.class.findUnique({
        where: { id: currentClassId },
      });

      if (!classExists || classExists.schoolId !== req.user.schoolId) {
        throw new ValidationError('Invalid class ID or class does not belong to your school');
      }
    }

    let temporaryParentPassword: string | undefined;

    const newStudent = await prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          schoolId: req.user!.schoolId!,
          admissionNumber,
          firstName,
          lastName,
          gender,
          dateOfBirth: new Date(dateOfBirth),
          enrollmentStatus: enrollmentStatus || 'ACTIVE',
          feeCategory: feeCategory || null,
          medicalNotes: medicalNotes || null,
          sports: sports || [],
          currentClassId: currentClassId || null,
        },
        include: {
          currentClass: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      if (currentClassId) {
        const currentAcademicYear = await tx.academicYear.findFirst({
          where: {
            schoolId: req.user!.schoolId!,
            isCurrent: true,
          },
        });

        if (currentAcademicYear) {
          await tx.enrollment.create({
            data: {
              studentId: student.id,
              classId: currentClassId,
              academicYearId: currentAcademicYear.id,
              status: enrollmentStatus || 'ACTIVE',
            },
          });
        }
      }

      if (parentEmail && parentName && parentPhoneNumber) {
        let parentUser = await tx.user.findUnique({
          where: { email: parentEmail },
        });

        if (parentUser && parentUser.role !== 'PARENT') {
          throw new ValidationError('A non-parent user already exists with this parent email');
        }

        if (!parentUser) {
          const password = generateTemporaryPassword();
          temporaryParentPassword = password;
          const { firstName: parentFirstName, lastName: parentLastName } = splitName(parentName);

          parentUser = await tx.user.create({
            data: {
              email: parentEmail,
              password: await bcrypt.hash(password, 10),
              firstName: parentFirstName,
              lastName: parentLastName,
              role: 'PARENT',
              schoolId: req.user!.schoolId!,
              isActive: true,
            },
          });
        }

        let guardian = await tx.guardian.findFirst({
          where: {
            schoolId: req.user!.schoolId!,
            OR: [
              { userId: parentUser.id },
              { email: parentEmail },
            ],
          },
        });

        if (!guardian) {
          const { firstName: parentFirstName, lastName: parentLastName } = splitName(parentName);

          guardian = await tx.guardian.create({
            data: {
              schoolId: req.user!.schoolId!,
              userId: parentUser.id,
              firstName: parentFirstName,
              lastName: parentLastName,
              relationship: parentRelationship || 'Parent',
              phone: parentPhoneNumber,
              email: parentEmail,
            },
          });
        } else if (!guardian.userId) {
          guardian = await tx.guardian.update({
            where: { id: guardian.id },
            data: { userId: parentUser.id },
          });
        }

        await tx.studentGuardian.upsert({
          where: {
            studentId_guardianId: {
              studentId: student.id,
              guardianId: guardian.id,
            },
          },
          update: { isPrimary: true },
          create: {
            studentId: student.id,
            guardianId: guardian.id,
            isPrimary: true,
          },
        });
      }

      return student;
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Student',
      entityId: newStudent.id,
      details: {
        admissionNumber: newStudent.admissionNumber,
        firstName: newStudent.firstName,
        lastName: newStudent.lastName,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Student created successfully',
      data: {
        ...newStudent,
        temporaryParentPassword,
      },
    });
  }),
);

/**
 * PUT /api/students/:id
 * Update student information
 */
router.put(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({
    params: studentIdParamSchema,
    body: updateStudentSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateStudentRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Check if student exists and belongs to user's school
    const student = await prisma.student.findUnique({
      where: { id },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    if (student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this student');
    }

    // If currentClassId is being updated, verify it
    if (req.body.currentClassId !== undefined && req.body.currentClassId !== null) {
      const classExists = await prisma.class.findUnique({
        where: { id: req.body.currentClassId },
      });

      if (!classExists || classExists.schoolId !== req.user.schoolId) {
        throw new ValidationError('Invalid class ID or class does not belong to your school');
      }
    }

    // Update student
    const updatedStudent = await prisma.student.update({
      where: { id },
      data: {
        ...(req.body.firstName && { firstName: req.body.firstName }),
        ...(req.body.lastName && { lastName: req.body.lastName }),
        ...(req.body.gender && { gender: req.body.gender }),
        ...(req.body.dateOfBirth && { dateOfBirth: new Date(req.body.dateOfBirth) }),
        ...(req.body.enrollmentStatus && { enrollmentStatus: req.body.enrollmentStatus }),
        ...(req.body.feeCategory !== undefined && { feeCategory: req.body.feeCategory }),
        ...(req.body.medicalNotes !== undefined && { medicalNotes: req.body.medicalNotes }),
        ...(req.body.sports !== undefined && { sports: req.body.sports }),
        ...(req.body.currentClassId !== undefined && { currentClassId: req.body.currentClassId }),
      },
      include: {
        currentClass: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'Student',
      entityId: id,
      details: req.body,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Student updated successfully',
      data: updatedStudent,
    });
  }),
);

/**
 * GET /api/students/:id/attendance
 * Get student attendance history with date range filter
 */
router.get(
  '/:id/attendance',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({
    params: studentIdParamSchema,
    query: dateRangeQuerySchema,
  }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const { startDate, endDate, page = 1, limit = 20 } = req.query as unknown as DateRangeQuery & { page?: number; limit?: number };

    // Verify student exists and belongs to user's school
    const student = await prisma.student.findUnique({
      where: { id },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    if (student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const skip = (page - 1) * limit;
    const where: Record<string, unknown> = {
      studentId: id,
    };

    if (startDate || endDate) {
      where.attendanceRecord = {
        date: {
          ...(startDate && { gte: new Date(startDate) }),
          ...(endDate && { lte: new Date(endDate) }),
        },
      };
    }

    // Get total count
    const total = await prisma.attendanceEntry.count({ where });

    // Get paginated attendance records
    const attendanceRecords = await prisma.attendanceEntry.findMany({
      where,
      include: {
        attendanceRecord: {
          select: {
            id: true,
            date: true,
            class: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: attendanceRecords,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  }),
);

/**
 * GET /api/students/:id/grades
 * Get student grades by term
 */
router.get(
  '/:id/grades',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: studentIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const { termId } = req.query;

    // Verify student exists and belongs to user's school
    const student = await prisma.student.findUnique({
      where: { id },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    if (student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const where: Record<string, unknown> = {
      studentId: id,
    };

    if (termId) {
      where.termId = termId;
    }

    const grades = await prisma.gradeItem.findMany({
      where,
      include: {
        subject: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        term: {
          select: {
            id: true,
            name: true,
            startDate: true,
            endDate: true,
          },
        },
      },
      orderBy: [{ term: { name: 'desc' } }, { subject: { name: 'asc' } }],
    });

    res.status(200).json({
      success: true,
      data: grades,
    });
  }),
);

/**
 * GET /api/students/:id/fees
 * Get student fee accounts and payment history
 */
router.get(
  '/:id/fees',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: studentIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Verify student exists and belongs to user's school
    const student = await prisma.student.findUnique({
      where: { id },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    if (student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const feeAccounts = await prisma.studentFeeAccount.findMany({
      where: { studentId: id },
      include: {
        academicYear: {
          select: {
            id: true,
            name: true,
          },
        },
        term: {
          select: {
            id: true,
            name: true,
          },
        },
        payments: {
          include: {
            receipt: {
              select: {
                receiptNumber: true,
                issuedAt: true,
              },
            },
          },
          orderBy: { paidAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: feeAccounts,
    });
  }),
);

/**
 * GET /api/students/:id/comments
 * Get student comments (filtered by visibility based on role)
 */
router.get(
  '/:id/comments',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: studentIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Verify student exists and belongs to user's school
    const student = await prisma.student.findUnique({
      where: { id },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    if (student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this student');
    }

    // Build visibility filter based on role
    const where: Record<string, unknown> = {
      studentId: id,
    };

    // PARENT role can only see comments visible to parents
    if (req.user.role === UserRole.PARENT) {
      where.isVisibleToParent = true;
    }

    const comments = await prisma.comment.findMany({
      where,
      include: {
        author: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            role: true,
          },
        },
        term: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: comments,
    });
  }),
);

/**
 * POST /api/students/import
 * Bulk import students from CSV
 * Requires: REGISTRAR, SCHOOL_ADMIN
 */
router.post(
  '/import',
  authenticate,
  authorize('REGISTRAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { students } = req.body as { students: CreateStudentRequest[] };

    if (!Array.isArray(students) || students.length === 0) {
      throw new ValidationError('Students array is required and must not be empty');
    }

    const results = {
      successful: 0,
      failed: 0,
      errors: [] as { row: number; error: string }[],
    };

    for (let i = 0; i < students.length; i++) {
      try {
        const studentData = students[i];

        // Validate schema
        const validatedData = createStudentSchema.parse(studentData);

        // Check uniqueness
        const existingStudent = await prisma.student.findUnique({
          where: {
            schoolId_admissionNumber: {
              schoolId: req.user.schoolId,
              admissionNumber: validatedData.admissionNumber,
            },
          },
        });

        if (existingStudent) {
          results.failed++;
          results.errors.push({
            row: i + 1,
            error: 'Admission number already exists',
          });
          continue;
        }

        // Create student
        await prisma.student.create({
          data: {
            schoolId: req.user.schoolId,
            admissionNumber: validatedData.admissionNumber,
            firstName: validatedData.firstName,
            lastName: validatedData.lastName,
            gender: validatedData.gender,
            dateOfBirth: new Date(validatedData.dateOfBirth),
            enrollmentStatus: validatedData.enrollmentStatus || 'ACTIVE',
            feeCategory: validatedData.feeCategory || null,
            medicalNotes: validatedData.medicalNotes || null,
            currentClassId: validatedData.currentClassId || null,
          },
        });

        results.successful++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          row: i + 1,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.IMPORT,
      entity: 'Student',
      entityId: 'bulk_import',
      details: results,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: results.failed === 0,
      message: `Import completed: ${results.successful} successful, ${results.failed} failed`,
      data: results,
    });
  }),
);

/**
 * GET /api/students/export
 * Export student list as CSV
 */
router.get(
  '/export',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const students = await prisma.student.findMany({
      where: { schoolId: req.user.schoolId },
      include: {
        currentClass: {
          select: {
            name: true,
          },
        },
      },
      orderBy: { admissionNumber: 'asc' },
    });

    // Generate CSV
    const headers = [
      'Admission Number',
      'First Name',
      'Last Name',
      'Gender',
      'Date of Birth',
      'Enrollment Status',
      'Current Class',
      'Fee Category',
      'Created At',
    ];

    const rows = students.map((student) => [
      student.admissionNumber,
      student.firstName,
      student.lastName,
      student.gender,
      student.dateOfBirth.toISOString().split('T')[0],
      student.enrollmentStatus,
      student.currentClass?.name || '',
      student.feeCategory || '',
      student.createdAt.toISOString().split('T')[0],
    ]);

    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="students_export.csv"');

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.EXPORT,
      entity: 'Student',
      entityId: 'bulk_export',
      details: {
        count: students.length,
      },
      ipAddress: req.ip,
    });

    res.send(csv);
  }),
);

export default router;
