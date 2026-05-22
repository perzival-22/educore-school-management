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

const createEventSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title must be less than 200 characters'),
  description: z.string().optional().nullable(),
  startDate: z.string().datetime('Invalid start date'),
  endDate: z.string().datetime('Invalid end date'),
  location: z.string().optional().nullable(),
  isPublic: z.boolean().default(true),
}).refine((data) => new Date(data.endDate) > new Date(data.startDate), {
  message: 'End date must be after start date',
  path: ['endDate'],
});

const updateEventSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title must be less than 200 characters').optional(),
  description: z.string().optional().nullable(),
  startDate: z.string().datetime('Invalid start date').optional(),
  endDate: z.string().datetime('Invalid end date').optional(),
  location: z.string().optional().nullable(),
  isPublic: z.boolean().optional(),
}).refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return new Date(data.endDate) > new Date(data.startDate);
    }
    return true;
  },
  {
    message: 'End date must be after start date',
    path: ['endDate'],
  },
);

const listEventsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

const eventIdParamSchema = z.object({
  id: z.string().min(1, 'Event ID is required'),
});

type CreateEventRequest = z.infer<typeof createEventSchema>;
type UpdateEventRequest = z.infer<typeof updateEventSchema>;
type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;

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
 * GET /api/events
 * List events with date range filter
 * Public events visible to parents, all events to staff
 * Requires: auth
 */
router.get(
  '/',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ query: listEventsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListEventsQuery).page || 1;
    const limit = (req.query as unknown as ListEventsQuery).limit || 10;
    const startDate = (req.query as unknown as ListEventsQuery).startDate;
    const endDate = (req.query as unknown as ListEventsQuery).endDate;

    const skip = (page - 1) * limit;

    // For PARENT role, only show public events
    const isPublicOnly = req.user.role === UserRole.PARENT;

    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
    };

    if (isPublicOnly) {
      where.isPublic = true;
    }

    if (startDate || endDate) {
      where.startDate = {};
      if (startDate) {
        (where.startDate as Record<string, unknown>).gte = new Date(startDate);
      }
      if (endDate) {
        (where.startDate as Record<string, unknown>).lte = new Date(endDate);
      }
    }

    const total = await prisma.event.count({ where });

    const events = await prisma.event.findMany({
      where,
      select: {
        id: true,
        title: true,
        description: true,
        startDate: true,
        endDate: true,
        location: true,
        isPublic: true,
        createdAt: true,
        updatedAt: true,
        createdBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
      orderBy: { startDate: 'asc' },
      skip,
      take: limit,
    });

    res.status(200).json({
      success: true,
      data: {
        events,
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
 * GET /api/events/:id
 * Get event detail
 * Requires: auth
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: eventIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        createdBy: {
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

    if (!event) {
      throw new NotFoundError('Event not found');
    }

    if (event.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this event');
    }

    // For PARENT role, only allow viewing public events
    if (req.user.role === UserRole.PARENT && !event.isPublic) {
      throw new ForbiddenError('You do not have access to this event');
    }

    res.status(200).json({
      success: true,
      data: event,
    });
  }),
);

/**
 * POST /api/events
 * Create event
 * Requires: auth, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ body: createEventSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateEventRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { title, description, startDate, endDate, location, isPublic } = req.body;

    const event = await prisma.event.create({
      data: {
        schoolId: req.user.schoolId,
        title,
        description,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        location,
        isPublic,
        createdByUserId: req.user.id,
      },
      include: {
        createdBy: {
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
      entity: 'Event',
      entityId: event.id,
      details: {
        title,
        isPublic,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: event,
    });
  }),
);

/**
 * PUT /api/events/:id
 * Update event
 * Requires: auth, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.put(
  '/:id',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: eventIdParamSchema, body: updateEventSchema }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateEventRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const { title, description, startDate, endDate, location, isPublic } = req.body;

    const event = await prisma.event.findUnique({
      where: { id },
    });

    if (!event) {
      throw new NotFoundError('Event not found');
    }

    if (event.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this event');
    }

    const updated = await prisma.event.update({
      where: { id },
      data: {
        title: title || undefined,
        description: description !== undefined ? description : undefined,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        location: location !== undefined ? location : undefined,
        isPublic: isPublic !== undefined ? isPublic : undefined,
      },
      include: {
        createdBy: {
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
      entity: 'Event',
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
 * DELETE /api/events/:id
 * Delete event
 * Requires: auth, SCHOOL_ADMIN, SUPER_ADMIN
 */
router.delete(
  '/:id',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: eventIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const event = await prisma.event.findUnique({
      where: { id },
    });

    if (!event) {
      throw new NotFoundError('Event not found');
    }

    if (event.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this event');
    }

    await prisma.event.delete({
      where: { id },
    });

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.DELETE,
      entity: 'Event',
      entityId: id,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Event deleted successfully',
    });
  }),
);

export default router;
