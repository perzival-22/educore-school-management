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

const router = Router();

// ============================================================================
// ZOD SCHEMAS
// ============================================================================

const createSubjectSchema = z.object({
  name: z.string().min(1, 'Subject name is required'),
  code: z.string().min(1, 'Subject code is required'),
  description: z.string().optional().nullable(),
});

const updateSubjectSchema = z.object({
  name: z.string().min(1, 'Subject name is required').optional(),
  code: z.string().min(1, 'Subject code is required').optional(),
  description: z.string().optional().nullable(),
});

const listSubjectsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  search: z.string().optional(),
});

const subjectIdParamSchema = z.object({
  id: z.string().min(1, 'Subject ID is required'),
});

type CreateSubjectRequest = z.infer<typeof createSubjectSchema>;
type UpdateSubjectRequest = z.infer<typeof updateSubjectSchema>;
type ListSubjectsQuery = z.infer<typeof listSubjectsQuerySchema>;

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
 * GET /api/subjects
 * List subjects for school
 */
router.get(
  '/',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ query: listSubjectsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListSubjectsQuery).page || 1;
    const limit = (req.query as unknown as ListSubjectsQuery).limit || 10;
    const search = (req.query as unknown as ListSubjectsQuery).search || '';

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
    };

    // Search by name or code
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Get total count
    const total = await prisma.subject.count({ where });

    // Get paginated subjects
    const subjects = await prisma.subject.findMany({
      where,
      select: {
        id: true,
        name: true,
        code: true,
        description: true,
        createdAt: true,
        _count: {
          select: {
            teacherAssignments: true,
          },
        },
      },
      skip,
      take: limit,
      orderBy: { name: 'asc' },
    });

    const formattedSubjects = subjects.map((subject) => ({
      id: subject.id,
      name: subject.name,
      code: subject.code,
      description: subject.description,
      assignmentCount: subject._count.teacherAssignments,
      createdAt: subject.createdAt,
    }));

    res.status(200).json({
      success: true,
      data: formattedSubjects,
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
 * GET /api/subjects/:id
 * Get subject detail
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: subjectIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const subject = await prisma.subject.findUnique({
      where: { id },
      include: {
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
            class: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!subject) {
      throw new NotFoundError('Subject not found');
    }

    if (subject.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this subject');
    }

    res.status(200).json({
      success: true,
      data: subject,
    });
  }),
);

/**
 * POST /api/subjects
 * Create subject
 * Requires: SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({ body: createSubjectSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateSubjectRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { name, code, description } = req.body;

    // Check if subject code already exists in school
    const existingSubject = await prisma.subject.findFirst({
      where: {
        schoolId: req.user.schoolId,
        code,
      },
    });

    if (existingSubject) {
      throw new ConflictError('Subject with this code already exists in your school');
    }

    // Create subject
    const newSubject = await prisma.subject.create({
      data: {
        schoolId: req.user.schoolId,
        name,
        code,
        description: description || null,
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Subject',
      entityId: newSubject.id,
      details: {
        name,
        code,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Subject created successfully',
      data: newSubject,
    });
  }),
);

/**
 * PUT /api/subjects/:id
 * Update subject
 * Requires: SCHOOL_ADMIN, SUPER_ADMIN
 */
router.put(
  '/:id',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({
    params: subjectIdParamSchema,
    body: updateSubjectSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateSubjectRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Check if subject exists and belongs to user's school
    const subject = await prisma.subject.findUnique({
      where: { id },
    });

    if (!subject) {
      throw new NotFoundError('Subject not found');
    }

    if (subject.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this subject');
    }

    // Check if new code conflicts with existing subjects
    if (req.body.code && req.body.code !== subject.code) {
      const conflictingSubject = await prisma.subject.findFirst({
        where: {
          schoolId: req.user.schoolId,
          code: req.body.code,
          NOT: { id },
        },
      });

      if (conflictingSubject) {
        throw new ConflictError('Subject with this code already exists in your school');
      }
    }

    // Update subject
    const updatedSubject = await prisma.subject.update({
      where: { id },
      data: {
        ...(req.body.name && { name: req.body.name }),
        ...(req.body.code && { code: req.body.code }),
        ...(req.body.description !== undefined && { description: req.body.description }),
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'Subject',
      entityId: id,
      details: req.body,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Subject updated successfully',
      data: updatedSubject,
    });
  }),
);

/**
 * DELETE /api/subjects/:id
 * Delete subject
 * Requires: SUPER_ADMIN
 */
router.delete(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({ params: subjectIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Check if subject exists and belongs to user's school
    const subject = await prisma.subject.findUnique({
      where: { id },
    });

    if (!subject) {
      throw new NotFoundError('Subject not found');
    }

    if (subject.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this subject');
    }

    // Check if subject is used in any assignments
    const assignmentCount = await prisma.teacherAssignment.count({
      where: { subjectId: id },
    });

    if (assignmentCount > 0) {
      throw new ValidationError(
        'Cannot delete subject as it is assigned to teachers. Remove all assignments first.',
      );
    }

    // Delete subject
    await prisma.subject.delete({
      where: { id },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.DELETE,
      entity: 'Subject',
      entityId: id,
      details: {
        name: subject.name,
        code: subject.code,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Subject deleted successfully',
    });
  }),
);

export default router;
