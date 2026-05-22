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

// ============================================================================
// ZOD SCHEMAS
// ============================================================================

const createAnnouncementSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title must be less than 200 characters'),
  content: z.string().min(1, 'Content is required'),
  isPublic: z.boolean().default(true),
});

const updateAnnouncementSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title must be less than 200 characters').optional(),
  content: z.string().min(1, 'Content is required').optional(),
  isPublic: z.boolean().optional(),
});

const listAnnouncementsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
});

const announcementIdParamSchema = z.object({
  id: z.string().min(1, 'Announcement ID is required'),
});

type CreateAnnouncementRequest = z.infer<typeof createAnnouncementSchema>;
type UpdateAnnouncementRequest = z.infer<typeof updateAnnouncementSchema>;
type ListAnnouncementsQuery = z.infer<typeof listAnnouncementsQuerySchema>;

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
 * GET /api/announcements
 * List announcements
 * Public announcements for parents, all for staff
 * Requires: auth
 */
router.get(
  '/',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ query: listAnnouncementsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListAnnouncementsQuery).page || 1;
    const limit = (req.query as unknown as ListAnnouncementsQuery).limit || 10;
    const skip = (page - 1) * limit;

    // For PARENT role, only show public announcements
    const isPublicOnly = req.user.role === UserRole.PARENT;

    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
    };

    if (isPublicOnly) {
      where.isPublic = true;
    }

    const total = await prisma.announcement.count({ where });

    const announcements = await prisma.announcement.findMany({
      where,
      select: {
        id: true,
        title: true,
        content: true,
        isPublic: true,
        publishedAt: true,
        createdAt: true,
        updatedAt: true,
        author: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
      orderBy: { publishedAt: 'desc' },
      skip,
      take: limit,
    });

    res.status(200).json({
      success: true,
      data: {
        announcements,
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
 * GET /api/announcements/:id
 * Get single announcement
 * Requires: auth
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: announcementIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const announcement = await prisma.announcement.findUnique({
      where: { id },
      include: {
        author: {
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

    if (!announcement) {
      throw new NotFoundError('Announcement not found');
    }

    if (announcement.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this announcement');
    }

    // For PARENT role, only allow viewing public announcements
    if (req.user.role === UserRole.PARENT && !announcement.isPublic) {
      throw new ForbiddenError('You do not have access to this announcement');
    }

    res.status(200).json({
      success: true,
      data: announcement,
    });
  }),
);

/**
 * POST /api/announcements
 * Create announcement
 * Requires: auth, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ body: createAnnouncementSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateAnnouncementRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { title, content, isPublic } = req.body;

    const announcement = await prisma.announcement.create({
      data: {
        schoolId: req.user.schoolId,
        title,
        content,
        isPublic,
        authorId: req.user.id,
      },
      include: {
        author: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Announcement',
      entityId: announcement.id,
      details: {
        title,
        isPublic,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: announcement,
    });
  }),
);

/**
 * PUT /api/announcements/:id
 * Update announcement
 * Requires: auth, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.put(
  '/:id',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: announcementIdParamSchema, body: updateAnnouncementSchema }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateAnnouncementRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const { title, content, isPublic } = req.body;

    const announcement = await prisma.announcement.findUnique({
      where: { id },
    });

    if (!announcement) {
      throw new NotFoundError('Announcement not found');
    }

    if (announcement.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this announcement');
    }

    const updated = await prisma.announcement.update({
      where: { id },
      data: {
        title: title || undefined,
        content: content || undefined,
        isPublic: isPublic !== undefined ? isPublic : undefined,
      },
      include: {
        author: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'Announcement',
      entityId: id,
      details: {
        title,
        isPublic,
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
 * DELETE /api/announcements/:id
 * Delete announcement (admin only)
 * Requires: auth, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.delete(
  '/:id',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: announcementIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const announcement = await prisma.announcement.findUnique({
      where: { id },
    });

    if (!announcement) {
      throw new NotFoundError('Announcement not found');
    }

    if (announcement.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this announcement');
    }

    await prisma.announcement.delete({
      where: { id },
    });

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.DELETE,
      entity: 'Announcement',
      entityId: id,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Announcement deleted successfully',
    });
  }),
);

export default router;
