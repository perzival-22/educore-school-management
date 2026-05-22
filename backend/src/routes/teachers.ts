import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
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

const createTeacherSchema = z.object({
  email: z.string().email('Invalid email address'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  staffId: z.string().min(1, 'Staff ID is required'),
  department: z.string().optional().nullable(),
  employmentStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'TERMINATED', 'RETIRED'] as const).optional(),
  phoneNumber: z.string().optional().nullable(),
});

const updateTeacherSchema = z.object({
  firstName: z.string().min(1, 'First name is required').optional(),
  lastName: z.string().min(1, 'Last name is required').optional(),
  department: z.string().optional().nullable(),
  employmentStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'TERMINATED', 'RETIRED'] as const).optional(),
  phoneNumber: z.string().optional().nullable(),
});

const createTeacherAssignmentSchema = z.object({
  classId: z.string().min(1, 'Class ID is required'),
  subjectId: z.string().min(1, 'Subject ID is required'),
  academicYearId: z.string().min(1, 'Academic year ID is required'),
});

const listTeachersQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  search: z.string().optional(),
  department: z.string().optional(),
});

const teacherIdParamSchema = z.object({
  id: z.string().min(1, 'Teacher ID is required'),
});

const assignmentIdParamSchema = z.object({
  teacherId: z.string().min(1, 'Teacher ID is required'),
  assignmentId: z.string().min(1, 'Assignment ID is required'),
});

type CreateTeacherRequest = z.infer<typeof createTeacherSchema>;
type UpdateTeacherRequest = z.infer<typeof updateTeacherSchema>;
type CreateTeacherAssignmentRequest = z.infer<typeof createTeacherAssignmentSchema>;
type ListTeachersQuery = z.infer<typeof listTeachersQuerySchema>;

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

/**
 * Helper function to generate temporary password
 */
function generateTemporaryPassword(): string {
  return crypto.randomBytes(8).toString('hex').substring(0, 12);
}

// ============================================================================
// ROUTES
// ============================================================================

/**
 * GET /api/teachers
 * List teachers with search and department filter
 */
router.get(
  '/',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ query: listTeachersQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListTeachersQuery).page || 1;
    const limit = (req.query as unknown as ListTeachersQuery).limit || 10;
    const search = (req.query as unknown as ListTeachersQuery).search || '';
    const department = (req.query as unknown as ListTeachersQuery).department;

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
    };

    // Search by name or staff ID
    if (search) {
      where.OR = [
        { user: { firstName: { contains: search, mode: 'insensitive' } } },
        { user: { lastName: { contains: search, mode: 'insensitive' } } },
        { staffId: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Filter by department
    if (department) {
      where.department = department;
    }

    // Get total count
    const total = await prisma.teacher.count({ where });

    // Get paginated teachers
    const teachers = await prisma.teacher.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            isActive: true,
          },
        },
        assignments: {
          select: {
            id: true,
            class: {
              select: {
                id: true,
                name: true,
              },
            },
            subject: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          take: 3,
        },
      },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: teachers,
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
 * GET /api/teachers/:id
 * Get teacher detail with assignments and classes
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: teacherIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const teacher = await prisma.teacher.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phoneNumber: true,
            isActive: true,
            createdAt: true,
          },
        },
        assignments: {
          include: {
            class: {
              select: {
                id: true,
                name: true,
                level: true,
                stream: true,
                academicYear: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
            subject: {
              select: {
                id: true,
                name: true,
                code: true,
              },
            },
          },
        },
        classTeachers: {
          select: {
            id: true,
            name: true,
            level: true,
            stream: true,
          },
        },
      },
    });

    if (!teacher) {
      throw new NotFoundError('Teacher not found');
    }

    if (teacher.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this teacher');
    }

    res.status(200).json({
      success: true,
      data: teacher,
    });
  }),
);

/**
 * POST /api/teachers
 * Create a new teacher and user account
 * Requires: SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({ body: createTeacherSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateTeacherRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { email, firstName, lastName, staffId, department, employmentStatus, phoneNumber } = req.body;

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictError('User with this email already exists');
    }

    // Check if staffId is unique per school
    const existingTeacher = await prisma.teacher.findUnique({
      where: { staffId },
    });

    if (existingTeacher && existingTeacher.schoolId === req.user.schoolId) {
      throw new ConflictError('Teacher with this staff ID already exists in this school');
    }

    // Generate temporary password
    const tempPassword = generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    // Create user and teacher in transaction
    const result = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email,
          firstName,
          lastName,
          role: 'TEACHER',
          schoolId: req.user!.schoolId!,
          password: hashedPassword,
          phoneNumber: phoneNumber || null,
          isActive: true,
        },
      });

      const newTeacher = await tx.teacher.create({
        data: {
          userId: newUser.id,
          schoolId: req.user!.schoolId!,
          staffId,
          department: department || null,
          employmentStatus: employmentStatus || 'ACTIVE',
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

      return { user: newUser, teacher: newTeacher };
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Teacher',
      entityId: result.teacher.id,
      details: {
        email: result.user.email,
        staffId,
        department,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Teacher created successfully',
      data: {
        teacher: result.teacher,
        temporaryPassword: tempPassword,
        passwordChangeRequired: true,
      },
    });
  }),
);

/**
 * PUT /api/teachers/:id
 * Update teacher information
 */
router.put(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({
    params: teacherIdParamSchema,
    body: updateTeacherSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateTeacherRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Check if teacher exists and belongs to user's school
    const teacher = await prisma.teacher.findUnique({
      where: { id },
    });

    if (!teacher) {
      throw new NotFoundError('Teacher not found');
    }

    if (teacher.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this teacher');
    }

    // Update user and teacher info
    const result = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: teacher.userId },
        data: {
          ...(req.body.firstName && { firstName: req.body.firstName }),
          ...(req.body.lastName && { lastName: req.body.lastName }),
          ...(req.body.phoneNumber !== undefined && { phoneNumber: req.body.phoneNumber }),
        },
      });

      const updatedTeacher = await tx.teacher.update({
        where: { id },
        data: {
          ...(req.body.department !== undefined && { department: req.body.department }),
          ...(req.body.employmentStatus && { employmentStatus: req.body.employmentStatus }),
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

      return updatedTeacher;
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'Teacher',
      entityId: id,
      details: req.body,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Teacher updated successfully',
      data: result,
    });
  }),
);

/**
 * GET /api/teachers/:id/assignments
 * Get teacher class and subject assignments
 */
router.get(
  '/:id/assignments',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: teacherIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Verify teacher exists and belongs to user's school
    const teacher = await prisma.teacher.findUnique({
      where: { id },
    });

    if (!teacher) {
      throw new NotFoundError('Teacher not found');
    }

    if (teacher.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this teacher');
    }

    const assignments = await prisma.teacherAssignment.findMany({
      where: { teacherId: id },
      include: {
        class: {
          select: {
            id: true,
            name: true,
            level: true,
            stream: true,
            academicYear: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        subject: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: assignments,
    });
  }),
);

/**
 * POST /api/teachers/:id/assignments
 * Assign teacher to class and subject
 * Requires: SCHOOL_ADMIN, HEAD_OF_DEPARTMENT, SUPER_ADMIN
 */
router.post(
  '/:id/assignments',
  authenticate,
  authorize('SCHOOL_ADMIN', 'HEAD_OF_DEPARTMENT', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({
    params: teacherIdParamSchema,
    body: createTeacherAssignmentSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, CreateTeacherAssignmentRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id: teacherId } = req.params;
    const { classId, subjectId, academicYearId } = req.body;

    // Verify teacher exists and belongs to user's school
    const teacher = await prisma.teacher.findUnique({
      where: { id: teacherId },
    });

    if (!teacher) {
      throw new NotFoundError('Teacher not found');
    }

    if (teacher.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this teacher');
    }

    // Verify class belongs to user's school
    const classExists = await prisma.class.findUnique({
      where: { id: classId },
    });

    if (!classExists || classExists.schoolId !== req.user.schoolId) {
      throw new ValidationError('Invalid class ID or class does not belong to your school');
    }

    // Verify subject belongs to user's school
    const subjectExists = await prisma.subject.findUnique({
      where: { id: subjectId },
    });

    if (!subjectExists || subjectExists.schoolId !== req.user.schoolId) {
      throw new ValidationError('Invalid subject ID or subject does not belong to your school');
    }

    // Verify academic year exists
    const academicYearExists = await prisma.academicYear.findUnique({
      where: { id: academicYearId },
    });

    if (!academicYearExists || academicYearExists.schoolId !== req.user.schoolId) {
      throw new ValidationError('Invalid academic year ID');
    }

    // Check if assignment already exists
    const existingAssignment = await prisma.teacherAssignment.findFirst({
      where: {
        teacherId,
        classId,
        subjectId,
        academicYearId,
      },
    });

    if (existingAssignment) {
      throw new ConflictError('This assignment already exists');
    }

    // Create assignment
    const assignment = await prisma.teacherAssignment.create({
      data: {
        teacherId,
        classId,
        subjectId,
        academicYearId,
      },
      include: {
        class: {
          select: {
            id: true,
            name: true,
          },
        },
        subject: {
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
      action: AuditAction.CREATE,
      entity: 'TeacherAssignment',
      entityId: assignment.id,
      details: {
        teacherId,
        classId,
        subjectId,
        academicYearId,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Teacher assignment created successfully',
      data: assignment,
    });
  }),
);

/**
 * DELETE /api/teachers/:teacherId/assignments/:assignmentId
 * Remove teacher assignment
 * Requires: SCHOOL_ADMIN, HEAD_OF_DEPARTMENT, SUPER_ADMIN
 */
router.delete(
  '/:teacherId/assignments/:assignmentId',
  authenticate,
  authorize('SCHOOL_ADMIN', 'HEAD_OF_DEPARTMENT', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({ params: assignmentIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { teacherId, assignmentId } = req.params;

    // Verify teacher exists and belongs to user's school
    const teacher = await prisma.teacher.findUnique({
      where: { id: teacherId },
    });

    if (!teacher) {
      throw new NotFoundError('Teacher not found');
    }

    if (teacher.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this teacher');
    }

    // Get assignment
    const assignment = await prisma.teacherAssignment.findUnique({
      where: { id: assignmentId },
    });

    if (!assignment) {
      throw new NotFoundError('Assignment not found');
    }

    if (assignment.teacherId !== teacherId) {
      throw new ValidationError('Assignment does not belong to this teacher');
    }

    // Delete assignment
    await prisma.teacherAssignment.delete({
      where: { id: assignmentId },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.DELETE,
      entity: 'TeacherAssignment',
      entityId: assignmentId,
      details: {
        teacherId,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Teacher assignment removed successfully',
    });
  }),
);

export default router;
