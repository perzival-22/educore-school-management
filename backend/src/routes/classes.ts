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

const createClassSchema = z.object({
  name: z.string().min(1, 'Class name is required'),
  level: z.string().min(1, 'Level is required'),
  stream: z.string().min(1, 'Stream is required'),
  academicYearId: z.string().min(1, 'Academic year ID is required'),
  classTeacherId: z.string().optional().nullable(),
});

const updateClassSchema = z.object({
  name: z.string().min(1, 'Class name is required').optional(),
  level: z.string().min(1, 'Level is required').optional(),
  stream: z.string().min(1, 'Stream is required').optional(),
  classTeacherId: z.string().optional().nullable(),
});

const enrollStudentSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
  status: z.enum(['ACTIVE', 'GRADUATED', 'TRANSFERRED', 'WITHDRAWN', 'SUSPENDED'] as const).optional(),
});

const listClassesQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  academicYearId: z.string().optional(),
  search: z.string().optional(),
});

const listClassStudentsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  enrollmentStatus: z.string().optional(),
});

const classIdParamSchema = z.object({
  id: z.string().min(1, 'Class ID is required'),
});

const classStudentParamSchema = z.object({
  id: z.string().min(1, 'Class ID is required'),
  studentId: z.string().min(1, 'Student ID is required'),
});

type CreateClassRequest = z.infer<typeof createClassSchema>;
type UpdateClassRequest = z.infer<typeof updateClassSchema>;
type EnrollStudentRequest = z.infer<typeof enrollStudentSchema>;
type ListClassesQuery = z.infer<typeof listClassesQuerySchema>;
type ListClassStudentsQuery = z.infer<typeof listClassStudentsQuerySchema>;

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
 * GET /api/classes
 * List classes with academic year filter
 */
router.get(
  '/',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ query: listClassesQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListClassesQuery).page || 1;
    const limit = (req.query as unknown as ListClassesQuery).limit || 10;
    const academicYearId = (req.query as unknown as ListClassesQuery).academicYearId;
    const search = (req.query as unknown as ListClassesQuery).search || '';

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
    };

    if (academicYearId) {
      where.academicYearId = academicYearId;
    }

    if (search) {
      where.name = { contains: search, mode: 'insensitive' };
    }

    // Get total count
    const total = await prisma.class.count({ where });

    // Get paginated classes
    const classes = await prisma.class.findMany({
      where,
      include: {
        academicYear: {
          select: {
            id: true,
            name: true,
          },
        },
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
        _count: {
          select: {
            enrollments: {
              where: { status: 'ACTIVE' },
            },
          },
        },
      },
      skip,
      take: limit,
      orderBy: [{ level: 'asc' }, { stream: 'asc' }],
    });

    const formattedClasses = classes.map((cls) => ({
      id: cls.id,
      name: cls.name,
      level: cls.level,
      stream: cls.stream,
      academicYear: cls.academicYear,
      classTeacher: cls.classTeacher,
      studentCount: cls._count.enrollments,
      createdAt: cls.createdAt,
    }));

    res.status(200).json({
      success: true,
      data: formattedClasses,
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
 * GET /api/classes/:id
 * Get class detail with enrolled students and teachers
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: classIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const classData = await prisma.class.findUnique({
      where: { id },
      include: {
        school: {
          select: {
            id: true,
            name: true,
          },
        },
        academicYear: {
          select: {
            id: true,
            name: true,
            startDate: true,
            endDate: true,
          },
        },
        classTeacher: {
          select: {
            id: true,
            staffId: true,
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
          },
        },
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            student: {
              select: {
                id: true,
                admissionNumber: true,
                firstName: true,
                lastName: true,
                gender: true,
              },
            },
          },
        },
        teacherAssignments: {
          include: {
            teacher: {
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
            subject: {
              select: {
                id: true,
                name: true,
                code: true,
              },
            },
          },
        },
      },
    });

    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    if (classData.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this class');
    }

    // Check teacher access: teachers can only see classes they're assigned to
    if (req.user.role === UserRole.TEACHER) {
      const isAssigned = classData.teacherAssignments.some(
        (assignment) => assignment.teacher.id === req.user!.id,
      );

      if (!isAssigned && classData.classTeacherId !== req.user.id) {
        throw new ForbiddenError('You do not have access to this class');
      }
    }

    res.status(200).json({
      success: true,
      data: classData,
    });
  }),
);

/**
 * POST /api/classes
 * Create a new class
 * Requires: SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({ body: createClassSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateClassRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { name, level, stream, academicYearId, classTeacherId } = req.body;

    // Verify academic year exists and belongs to user's school
    const academicYearExists = await prisma.academicYear.findUnique({
      where: { id: academicYearId },
    });

    if (!academicYearExists || academicYearExists.schoolId !== req.user.schoolId) {
      throw new ValidationError('Invalid academic year ID or year does not belong to your school');
    }

    // If classTeacherId is provided, verify it
    if (classTeacherId) {
      const teacher = await prisma.teacher.findUnique({
        where: { id: classTeacherId },
      });

      if (!teacher || teacher.schoolId !== req.user.schoolId) {
        throw new ValidationError('Invalid teacher ID or teacher does not belong to your school');
      }
    }

    // Create class
    const newClass = await prisma.class.create({
      data: {
        schoolId: req.user.schoolId,
        academicYearId,
        name,
        level,
        stream,
        classTeacherId: classTeacherId || null,
      },
      include: {
        academicYear: {
          select: {
            id: true,
            name: true,
          },
        },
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
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Class',
      entityId: newClass.id,
      details: {
        name: newClass.name,
        level: newClass.level,
        stream: newClass.stream,
        academicYearId,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Class created successfully',
      data: newClass,
    });
  }),
);

/**
 * PUT /api/classes/:id
 * Update class (assign class teacher, etc.)
 */
router.put(
  '/:id',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({
    params: classIdParamSchema,
    body: updateClassSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateClassRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Check if class exists and belongs to user's school
    const classData = await prisma.class.findUnique({
      where: { id },
    });

    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    if (classData.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this class');
    }

    // If classTeacherId is being updated, verify it
    if (req.body.classTeacherId !== undefined && req.body.classTeacherId !== null) {
      const teacher = await prisma.teacher.findUnique({
        where: { id: req.body.classTeacherId },
      });

      if (!teacher || teacher.schoolId !== req.user.schoolId) {
        throw new ValidationError('Invalid teacher ID or teacher does not belong to your school');
      }
    }

    // Update class
    const updatedClass = await prisma.class.update({
      where: { id },
      data: {
        ...(req.body.name && { name: req.body.name }),
        ...(req.body.level && { level: req.body.level }),
        ...(req.body.stream && { stream: req.body.stream }),
        ...(req.body.classTeacherId !== undefined && { classTeacherId: req.body.classTeacherId }),
      },
      include: {
        academicYear: {
          select: {
            id: true,
            name: true,
          },
        },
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
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'Class',
      entityId: id,
      details: req.body,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Class updated successfully',
      data: updatedClass,
    });
  }),
);

/**
 * GET /api/classes/:id/students
 * Get enrolled students in a class
 */
router.get(
  '/:id/students',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({
    params: classIdParamSchema,
    query: listClassStudentsQuerySchema,
  }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const page = (req.query as unknown as ListClassStudentsQuery).page || 1;
    const limit = (req.query as unknown as ListClassStudentsQuery).limit || 20;
    const enrollmentStatus = (req.query as unknown as ListClassStudentsQuery).enrollmentStatus;

    // Verify class exists and belongs to user's school
    const classData = await prisma.class.findUnique({
      where: { id },
    });

    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    if (classData.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this class');
    }

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      classId: id,
    };

    if (enrollmentStatus) {
      where.status = enrollmentStatus;
    }

    // Get total count
    const total = await prisma.enrollment.count({ where });

    // Get paginated enrollments
    const enrollments = await prisma.enrollment.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            admissionNumber: true,
            firstName: true,
            lastName: true,
            gender: true,
            dateOfBirth: true,
            enrollmentStatus: true,
          },
        },
      },
      skip,
      take: limit,
      orderBy: { enrolledAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: enrollments,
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
 * POST /api/classes/:id/students
 * Enroll a student in a class
 * Requires: REGISTRAR, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/:id/students',
  authenticate,
  authorize('REGISTRAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({
    params: classIdParamSchema,
    body: enrollStudentSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, EnrollStudentRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id: classId } = req.params;
    const { studentId, status = 'ACTIVE' } = req.body;

    // Verify class exists and belongs to user's school
    const classData = await prisma.class.findUnique({
      where: { id: classId },
    });

    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    if (classData.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this class');
    }

    // Verify student exists and belongs to user's school
    const student = await prisma.student.findUnique({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    if (student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this student');
    }

    // Check if enrollment already exists
    const existingEnrollment = await prisma.enrollment.findFirst({
      where: {
        studentId,
        classId,
        academicYearId: classData.academicYearId,
      },
    });

    if (existingEnrollment) {
      throw new ConflictError('Student is already enrolled in this class for this academic year');
    }

    // Create enrollment
    const enrollment = await prisma.enrollment.create({
      data: {
        studentId,
        classId,
        academicYearId: classData.academicYearId,
        status,
      },
      include: {
        student: {
          select: {
            id: true,
            admissionNumber: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // Update student's current class
    await prisma.student.update({
      where: { id: studentId },
      data: { currentClassId: classId },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Enrollment',
      entityId: enrollment.id,
      details: {
        studentId,
        classId,
        academicYearId: classData.academicYearId,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Student enrolled successfully',
      data: enrollment,
    });
  }),
);

/**
 * DELETE /api/classes/:id/students/:studentId
 * Remove student from class
 * Requires: REGISTRAR, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.delete(
  '/:id/students/:studentId',
  authenticate,
  authorize('REGISTRAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({ params: classStudentParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id: classId, studentId } = req.params;

    // Verify class exists and belongs to user's school
    const classData = await prisma.class.findUnique({
      where: { id: classId },
    });

    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    if (classData.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this class');
    }

    // Find enrollment
    const enrollment = await prisma.enrollment.findFirst({
      where: {
        studentId,
        classId,
        academicYearId: classData.academicYearId,
      },
    });

    if (!enrollment) {
      throw new NotFoundError('Enrollment not found');
    }

    // Mark enrollment as inactive (soft delete)
    await prisma.enrollment.update({
      where: { id: enrollment.id },
      data: { status: 'WITHDRAWN', exitedAt: new Date() },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.DELETE,
      entity: 'Enrollment',
      entityId: enrollment.id,
      details: {
        studentId,
        classId,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Student removed from class successfully',
    });
  }),
);

/**
 * GET /api/classes/:id/subjects
 * Get subjects taught in a class
 */
router.get(
  '/:id/subjects',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: classIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Verify class exists and belongs to user's school
    const classData = await prisma.class.findUnique({
      where: { id },
    });

    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    if (classData.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this class');
    }

    // Get unique subjects for this class
    const subjects = await prisma.teacherAssignment.findMany({
      where: { classId: id },
      include: {
        subject: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        teacher: {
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
      orderBy: { subject: { name: 'asc' } },
    });

    res.status(200).json({
      success: true,
      data: subjects,
    });
  }),
);

export default router;
