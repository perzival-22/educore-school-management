import { Router, Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../config/database.js';
import {
  asyncHandler,
  UnauthorizedError,
  ValidationError,
  NotFoundError,
  ForbiddenError,
} from '../middleware/errorHandler.js';
import { authenticate, authorize, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import logger from '../utils/logger.js';
import { writeAuditLog, AuditAction } from '../utils/auditLog.js';
import { UserRole } from '../types/express.js';

const router = Router();

// Zod Schemas
const createCommentSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
  type: z.enum(['ACADEMIC', 'BEHAVIOR', 'ATTENDANCE', 'INTERNAL', 'PARENT_VISIBLE']),
  content: z.string().min(1, 'Comment content is required').max(2000, 'Comment too long'),
  termId: z.string().min(1, 'Term ID is required'),
  isVisibleToParent: z.boolean().optional().default(false),
});

const updateCommentSchema = z.object({
  content: z.string().min(1, 'Comment content is required').max(2000, 'Comment too long'),
  isVisibleToParent: z.boolean().optional(),
});

const getCommentsFilterSchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  type: z
    .enum(['ACADEMIC', 'BEHAVIOR', 'ATTENDANCE', 'INTERNAL', 'PARENT_VISIBLE'])
    .optional(),
  termId: z.string().optional(),
  visibleToParent: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => (val ? val === 'true' : undefined)),
});

const studentIdParamSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
});

const commentIdParamSchema = z.object({
  id: z.string().min(1, 'Comment ID is required'),
});

type CreateCommentRequest = z.infer<typeof createCommentSchema>;
type UpdateCommentRequest = z.infer<typeof updateCommentSchema>;
type GetCommentsFilterQuery = z.infer<typeof getCommentsFilterSchema>;

/**
 * GET /comments/student/:studentId
 * Get comments for a student with optional filtering
 */
router.get(
  '/student/:studentId',
  authenticate,
  requireAuth,
  validate({ params: studentIdParamSchema, query: getCommentsFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId } = req.params as unknown as { studentId: string };
    const page = ((req.query as unknown as GetCommentsFilterQuery).page || 1) as number;
    const limit = ((req.query as unknown as GetCommentsFilterQuery).limit || 10) as number;
    const type = (req.query as unknown as GetCommentsFilterQuery).type;
    const termId = (req.query as unknown as GetCommentsFilterQuery).termId;
    const visibleToParent = (req.query as unknown as GetCommentsFilterQuery).visibleToParent;

    const skip = (page - 1) * limit;

    // Check student exists
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, firstName: true, lastName: true, admissionNumber: true },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    // Build where filter
    const where: Record<string, unknown> = { studentId };

    if (type) {
      where.type = type;
    }

    if (termId) {
      where.termId = termId;
    }

    // Handle visibility filter based on user role
    if (req.user.role === UserRole.PARENT) {
      // Parents can only see parent-visible comments
      where.isVisibleToParent = true;
    } else if (visibleToParent !== undefined) {
      where.isVisibleToParent = visibleToParent;
    }

    // Get total count
    const total = await prisma.comment.count({ where });

    // Get paginated comments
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
      skip,
      take: limit,
    });

    res.status(200).json({
      success: true,
      data: {
        student,
        comments,
      },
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
 * POST /comments
 * Create a new comment for a student
 */
router.post(
  '/',
  authenticate,
  authorize('TEACHER', 'SCHOOL_ADMIN', 'HEAD_OF_DEPARTMENT'),
  requireAuth,
  validate({ body: createCommentSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateCommentRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId, type, content, termId, isVisibleToParent } = req.body;

    // Check student exists
    const student = await prisma.student.findUnique({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    // Check term exists
    const term = await prisma.term.findUnique({
      where: { id: termId },
    });

    if (!term) {
      throw new NotFoundError('Term not found');
    }

    // Create comment
    const comment = await prisma.comment.create({
      data: {
        studentId,
        authorId: req.user.id,
        type: type as any,
        content,
        termId,
        isVisibleToParent,
      },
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
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Comment',
      entityId: comment.id,
      details: {
        studentId,
        type,
        visibleToParent: isVisibleToParent,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Comment created successfully',
      data: comment,
    });
  }),
);

/**
 * PUT /comments/:id
 * Update a comment (author only)
 */
router.put(
  '/:id',
  authenticate,
  requireAuth,
  validate({ params: commentIdParamSchema, body: updateCommentSchema }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateCommentRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const { content, isVisibleToParent } = req.body;

    // Get comment
    const comment = await prisma.comment.findUnique({
      where: { id },
      include: {
        author: true,
      },
    });

    if (!comment) {
      throw new NotFoundError('Comment not found');
    }

    // Check authorization (author or admin)
    if (req.user.id !== comment.authorId && req.user.role !== UserRole.SCHOOL_ADMIN) {
      throw new ForbiddenError('You do not have permission to update this comment');
    }

    // Update comment
    const updatedComment = await prisma.comment.update({
      where: { id },
      data: {
        content,
        ...(isVisibleToParent !== undefined && { isVisibleToParent }),
        updatedAt: new Date(),
      },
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
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'Comment',
      entityId: id,
      details: {
        updatedFields: {
          content: content ? 'updated' : 'unchanged',
          isVisibleToParent: isVisibleToParent !== undefined ? 'updated' : 'unchanged',
        },
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Comment updated successfully',
      data: updatedComment,
    });
  }),
);

/**
 * DELETE /comments/:id
 * Delete a comment (author or admin only)
 */
router.delete(
  '/:id',
  authenticate,
  requireAuth,
  validate({ params: commentIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params as unknown as { id: string };

    // Get comment
    const comment = await prisma.comment.findUnique({
      where: { id },
      include: {
        author: true,
        student: true,
      },
    });

    if (!comment) {
      throw new NotFoundError('Comment not found');
    }

    // Check authorization (author or admin)
    if (req.user.id !== comment.authorId && req.user.role !== UserRole.SCHOOL_ADMIN) {
      throw new ForbiddenError('You do not have permission to delete this comment');
    }

    // Delete comment
    await prisma.comment.delete({
      where: { id },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.DELETE,
      entity: 'Comment',
      entityId: id,
      details: {
        studentName: `${comment.student.firstName} ${comment.student.lastName}`,
        commentType: comment.type,
        deletedAt: new Date(),
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Comment deleted successfully',
    });
  }),
);

export default router;
