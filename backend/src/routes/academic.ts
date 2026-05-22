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

const createAcademicYearSchema = z.object({
  name: z.string().min(1, 'Academic year name is required'),
  startDate: z.string().datetime('Invalid start date'),
  endDate: z.string().datetime('Invalid end date'),
  isCurrent: z.boolean().optional(),
});

const updateAcademicYearSchema = z.object({
  name: z.string().min(1, 'Academic year name is required').optional(),
  startDate: z.string().datetime('Invalid start date').optional(),
  endDate: z.string().datetime('Invalid end date').optional(),
  isCurrent: z.boolean().optional(),
});

const createTermSchema = z.object({
  name: z.string().min(1, 'Term name is required'),
  startDate: z.string().datetime('Invalid start date'),
  endDate: z.string().datetime('Invalid end date'),
  isCurrent: z.boolean().optional(),
});

const updateTermSchema = z.object({
  name: z.string().min(1, 'Term name is required').optional(),
  startDate: z.string().datetime('Invalid start date').optional(),
  endDate: z.string().datetime('Invalid end date').optional(),
  isCurrent: z.boolean().optional(),
});

const listAcademicYearsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  search: z.string().optional(),
});

const academicYearIdParamSchema = z.object({
  id: z.string().min(1, 'Academic year ID is required'),
});

const termIdParamSchema = z.object({
  academicYearId: z.string().min(1, 'Academic year ID is required'),
  id: z.string().min(1, 'Term ID is required'),
});

type CreateAcademicYearRequest = z.infer<typeof createAcademicYearSchema>;
type UpdateAcademicYearRequest = z.infer<typeof updateAcademicYearSchema>;
type CreateTermRequest = z.infer<typeof createTermSchema>;
type UpdateTermRequest = z.infer<typeof updateTermSchema>;
type ListAcademicYearsQuery = z.infer<typeof listAcademicYearsQuerySchema>;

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
 * GET /api/academic-years
 * List academic years
 */
router.get(
  '/',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ query: listAcademicYearsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListAcademicYearsQuery).page || 1;
    const limit = (req.query as unknown as ListAcademicYearsQuery).limit || 10;
    const search = (req.query as unknown as ListAcademicYearsQuery).search || '';

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
    };

    if (search) {
      where.name = { contains: search, mode: 'insensitive' };
    }

    // Get total count
    const total = await prisma.academicYear.count({ where });

    // Get paginated academic years
    const academicYears = await prisma.academicYear.findMany({
      where,
      include: {
        terms: {
          select: {
            id: true,
            name: true,
            startDate: true,
            endDate: true,
            isCurrent: true,
          },
        },
        _count: {
          select: {
            classes: true,
          },
        },
      },
      skip,
      take: limit,
      orderBy: { name: 'desc' },
    });

    const formattedYears = academicYears.map((year) => ({
      id: year.id,
      name: year.name,
      startDate: year.startDate,
      endDate: year.endDate,
      isCurrent: year.isCurrent,
      termCount: year.terms.length,
      classCount: year._count.classes,
      terms: year.terms,
    }));

    res.status(200).json({
      success: true,
      data: formattedYears,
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
 * GET /api/academic-years/:id
 * Get academic year detail
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: academicYearIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const academicYear = await prisma.academicYear.findUnique({
      where: { id },
      include: {
        terms: {
          orderBy: { startDate: 'asc' },
        },
        classes: {
          select: {
            id: true,
            name: true,
            level: true,
            stream: true,
          },
        },
      },
    });

    if (!academicYear) {
      throw new NotFoundError('Academic year not found');
    }

    if (academicYear.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this academic year');
    }

    res.status(200).json({
      success: true,
      data: academicYear,
    });
  }),
);

/**
 * POST /api/academic-years
 * Create academic year
 * Requires: SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({ body: createAcademicYearSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateAcademicYearRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { name, startDate, endDate, isCurrent = false } = req.body;

    // Validate date range
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start >= end) {
      throw new ValidationError('Start date must be before end date');
    }

    // Check if academic year name already exists
    const existingYear = await prisma.academicYear.findUnique({
      where: {
        schoolId_name: {
          schoolId: req.user.schoolId,
          name,
        },
      },
    });

    if (existingYear) {
      throw new ConflictError('Academic year with this name already exists in your school');
    }

    // If setting as current, unset previous current year
    if (isCurrent) {
      await prisma.academicYear.updateMany({
        where: {
          schoolId: req.user.schoolId,
          isCurrent: true,
        },
        data: { isCurrent: false },
      });
    }

    // Create academic year
    const newYear = await prisma.academicYear.create({
      data: {
        schoolId: req.user.schoolId,
        name,
        startDate: start,
        endDate: end,
        isCurrent,
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'AcademicYear',
      entityId: newYear.id,
      details: {
        name,
        startDate,
        endDate,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Academic year created successfully',
      data: newYear,
    });
  }),
);

/**
 * PUT /api/academic-years/:id
 * Update academic year
 * Requires: SCHOOL_ADMIN, SUPER_ADMIN
 */
router.put(
  '/:id',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({
    params: academicYearIdParamSchema,
    body: updateAcademicYearSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateAcademicYearRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Check if academic year exists and belongs to user's school
    const academicYear = await prisma.academicYear.findUnique({
      where: { id },
    });

    if (!academicYear) {
      throw new NotFoundError('Academic year not found');
    }

    if (academicYear.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this academic year');
    }

    // Validate date range if both provided
    if (req.body.startDate && req.body.endDate) {
      const start = new Date(req.body.startDate);
      const end = new Date(req.body.endDate);

      if (start >= end) {
        throw new ValidationError('Start date must be before end date');
      }
    }

    // If setting as current, unset previous current year
    if (req.body.isCurrent === true) {
      await prisma.academicYear.updateMany({
        where: {
          schoolId: req.user.schoolId,
          isCurrent: true,
          NOT: { id },
        },
        data: { isCurrent: false },
      });
    }

    // Update academic year
    const updatedYear = await prisma.academicYear.update({
      where: { id },
      data: {
        ...(req.body.name && { name: req.body.name }),
        ...(req.body.startDate && { startDate: new Date(req.body.startDate) }),
        ...(req.body.endDate && { endDate: new Date(req.body.endDate) }),
        ...(req.body.isCurrent !== undefined && { isCurrent: req.body.isCurrent }),
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'AcademicYear',
      entityId: id,
      details: req.body,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Academic year updated successfully',
      data: updatedYear,
    });
  }),
);

/**
 * GET /api/academic-years/:id/terms
 * Get terms for academic year
 */
router.get(
  '/:id/terms',
  authenticate,
  requireAuth,
  requireSchoolAuth,
  validate({ params: academicYearIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    // Verify academic year exists and belongs to user's school
    const academicYear = await prisma.academicYear.findUnique({
      where: { id },
    });

    if (!academicYear) {
      throw new NotFoundError('Academic year not found');
    }

    if (academicYear.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this academic year');
    }

    // Get terms
    const terms = await prisma.term.findMany({
      where: { academicYearId: id },
      orderBy: { startDate: 'asc' },
    });

    res.status(200).json({
      success: true,
      data: terms,
    });
  }),
);

/**
 * POST /api/academic-years/:id/terms
 * Create term
 * Requires: SCHOOL_ADMIN, SUPER_ADMIN
 */
router.post(
  '/:id/terms',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({
    params: academicYearIdParamSchema,
    body: createTermSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, CreateTermRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id: academicYearId } = req.params;
    const { name, startDate, endDate, isCurrent = false } = req.body;

    // Verify academic year exists and belongs to user's school
    const academicYear = await prisma.academicYear.findUnique({
      where: { id: academicYearId },
    });

    if (!academicYear) {
      throw new NotFoundError('Academic year not found');
    }

    if (academicYear.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this academic year');
    }

    // Validate date range
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start >= end) {
      throw new ValidationError('Start date must be before end date');
    }

    // Validate dates are within academic year
    if (start < academicYear.startDate || end > academicYear.endDate) {
      throw new ValidationError('Term dates must be within the academic year dates');
    }

    // Check if term name already exists for this academic year
    const existingTerm = await prisma.term.findFirst({
      where: {
        academicYearId,
        name,
      },
    });

    if (existingTerm) {
      throw new ConflictError('Term with this name already exists for this academic year');
    }

    // If setting as current, unset previous current term
    if (isCurrent) {
      await prisma.term.updateMany({
        where: {
          academicYearId,
          isCurrent: true,
        },
        data: { isCurrent: false },
      });
    }

    // Create term
    const newTerm = await prisma.term.create({
      data: {
        academicYearId,
        name,
        startDate: start,
        endDate: end,
        isCurrent,
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Term',
      entityId: newTerm.id,
      details: {
        name,
        startDate,
        endDate,
        academicYearId,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Term created successfully',
      data: newTerm,
    });
  }),
);

/**
 * PUT /api/academic-years/:academicYearId/terms/:id
 * Update term
 * Requires: SCHOOL_ADMIN, SUPER_ADMIN
 */
router.put(
  '/:academicYearId/terms/:id',
  authenticate,
  authorize('SCHOOL_ADMIN', 'SUPER_ADMIN'),
  requireAuth,
  requireSchoolAuth,
  validate({
    params: termIdParamSchema,
    body: updateTermSchema,
  }),
  asyncHandler(async (req: Request<{ academicYearId: string; id: string }, {}, UpdateTermRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { academicYearId, id: termId } = req.params;

    // Verify academic year exists and belongs to user's school
    const academicYear = await prisma.academicYear.findUnique({
      where: { id: academicYearId },
    });

    if (!academicYear) {
      throw new NotFoundError('Academic year not found');
    }

    if (academicYear.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this academic year');
    }

    // Verify term exists and belongs to academic year
    const term = await prisma.term.findUnique({
      where: { id: termId },
    });

    if (!term || term.academicYearId !== academicYearId) {
      throw new NotFoundError('Term not found');
    }

    // Validate date range if both provided
    if (req.body.startDate && req.body.endDate) {
      const start = new Date(req.body.startDate);
      const end = new Date(req.body.endDate);

      if (start >= end) {
        throw new ValidationError('Start date must be before end date');
      }

      // Validate within academic year
      if (start < academicYear.startDate || end > academicYear.endDate) {
        throw new ValidationError('Term dates must be within the academic year dates');
      }
    }

    // If setting as current, unset previous current term
    if (req.body.isCurrent === true) {
      await prisma.term.updateMany({
        where: {
          academicYearId,
          isCurrent: true,
          NOT: { id: termId },
        },
        data: { isCurrent: false },
      });
    }

    // Update term
    const updatedTerm = await prisma.term.update({
      where: { id: termId },
      data: {
        ...(req.body.name && { name: req.body.name }),
        ...(req.body.startDate && { startDate: new Date(req.body.startDate) }),
        ...(req.body.endDate && { endDate: new Date(req.body.endDate) }),
        ...(req.body.isCurrent !== undefined && { isCurrent: req.body.isCurrent }),
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'Term',
      entityId: termId,
      details: req.body,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Term updated successfully',
      data: updatedTerm,
    });
  }),
);

export default router;
