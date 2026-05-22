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
import { validate, validateRequest } from '../middleware/validate.js';
import logger from '../utils/logger.js';
import { writeAuditLog, AuditAction } from '../utils/auditLog.js';
import { UserRole } from '../types/express.js';

const router = Router();

// Zod Schemas
const createUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  role: z.enum([
    'SUPER_ADMIN',
    'SCHOOL_ADMIN',
    'REGISTRAR',
    'BURSAR',
    'TEACHER',
    'HEAD_OF_DEPARTMENT',
    'PARENT',
  ] as const),
  schoolId: z.string().optional().nullable(),
  phoneNumber: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
});

const updateUserSchema = z.object({
  firstName: z.string().min(1, 'First name is required').optional(),
  lastName: z.string().min(1, 'Last name is required').optional(),
  phoneNumber: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
});

const resetPasswordSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
});

const listUsersQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  search: z.string().optional(),
  role: z
    .enum(['SUPER_ADMIN', 'SCHOOL_ADMIN', 'REGISTRAR', 'BURSAR', 'TEACHER', 'HEAD_OF_DEPARTMENT', 'PARENT'] as const)
    .optional(),
});

const userIdParamSchema = z.object({
  id: z.string().min(1, 'User ID is required'),
});

type CreateUserRequest = z.infer<typeof createUserSchema>;
type UpdateUserRequest = z.infer<typeof updateUserSchema>;
type ResetPasswordRequest = z.infer<typeof resetPasswordSchema>;
type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

/**
 * Generate a temporary password for new users
 */
function generateTemporaryPassword(): string {
  return crypto.randomBytes(8).toString('hex').substring(0, 12);
}

/**
 * GET /api/users
 * List all users with pagination, search, and role filtering
 * Admin only
 */
router.get(
  '/',
  authenticate,
  authorize('SUPER_ADMIN', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ query: listUsersQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListUsersQuery).page || 1;
    const limit = (req.query as unknown as ListUsersQuery).limit || 10;
    const search = (req.query as unknown as ListUsersQuery).search || '';
    const role = (req.query as unknown as ListUsersQuery).role;

    const skip = (page - 1) * limit;

    // Build filter conditions
    const where: Record<string, unknown> = {};

    // SCHOOL_ADMIN can only see users in their school
    if (req.user.role === UserRole.SCHOOL_ADMIN && req.user.schoolId) {
      where.schoolId = req.user.schoolId;
    }

    // Search by email or name
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Filter by role
    if (role) {
      where.role = role;
    }

    // Get total count
    const total = await prisma.user.count({ where });

    // Get paginated users
    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        schoolId: true,
        isActive: true,
        phoneNumber: true,
        createdAt: true,
        lastLogin: true,
      },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: users,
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
 * GET /api/users/:id
 * Get user by ID
 */
router.get(
  '/:id',
  authenticate,
  requireAuth,
  validate({ params: userIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params as unknown as { id: string };

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        schoolId: true,
        isActive: true,
        phoneNumber: true,
        address: true,
        createdAt: true,
        lastLogin: true,
      },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Check authorization: users can only see their own profile unless they're admin
    if (req.user.role !== UserRole.SUPER_ADMIN && req.user.id !== id) {
      if (req.user.role === UserRole.SCHOOL_ADMIN && user.schoolId !== req.user.schoolId) {
        throw new ForbiddenError('You do not have permission to view this user');
      }
      if (req.user.role !== UserRole.SCHOOL_ADMIN) {
        throw new ForbiddenError('You can only view your own profile');
      }
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  }),
);

/**
 * POST /api/users
 * Create a new user
 * Admin only
 */
router.post(
  '/',
  authenticate,
  authorize('SUPER_ADMIN', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ body: createUserSchema }),
  asyncHandler(async (req: Request<{}, {}, CreateUserRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { email, firstName, lastName, role, schoolId, phoneNumber, address } = req.body;

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictError('User with this email already exists');
    }

    // SCHOOL_ADMIN can only create users in their own school
    if (req.user.role === UserRole.SCHOOL_ADMIN) {
      if (schoolId && schoolId !== req.user.schoolId) {
        throw new ForbiddenError('You can only create users in your own school');
      }
    }

    // Generate temporary password
    const tempPassword = generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(tempPassword, 10);
    const resolvedSchoolId = schoolId || req.user.schoolId;

    if (!resolvedSchoolId) {
      throw new ValidationError('School ID is required to create a user');
    }

    // Create user
    const newUser = await prisma.user.create({
      data: {
        email,
        firstName,
        lastName,
        role,
        schoolId: resolvedSchoolId,
        phoneNumber: phoneNumber || null,
        address: address || null,
        password: hashedPassword,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        schoolId: true,
        isActive: true,
        createdAt: true,
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'User',
      entityId: newUser.id,
      details: {
        email: newUser.email,
        role: newUser.role,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: {
        ...newUser,
        temporaryPassword: tempPassword,
        passwordChangeRequired: true,
      },
    });
  }),
);

/**
 * PUT /api/users/:id
 * Update user information
 */
router.put(
  '/:id',
  authenticate,
  requireAuth,
  validate({
    params: userIdParamSchema,
    body: updateUserSchema,
  }),
  asyncHandler(async (req: Request<{ id: string }, {}, UpdateUserRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const { firstName, lastName, phoneNumber, address } = req.body;

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Authorization: users can only update their own profile unless they're admin
    if (req.user.role !== UserRole.SUPER_ADMIN && req.user.id !== id) {
      if (req.user.role === UserRole.SCHOOL_ADMIN && user.schoolId !== req.user.schoolId) {
        throw new ForbiddenError('You do not have permission to update this user');
      }
      if (req.user.role !== UserRole.SCHOOL_ADMIN) {
        throw new ForbiddenError('You can only update your own profile');
      }
    }

    // Update user
    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        ...(firstName && { firstName }),
        ...(lastName && { lastName }),
        ...(phoneNumber !== undefined && { phoneNumber }),
        ...(address !== undefined && { address }),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        schoolId: true,
        phoneNumber: true,
        address: true,
        isActive: true,
        createdAt: true,
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'User',
      entityId: id,
      details: {
        firstName,
        lastName,
        phoneNumber,
        address,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      data: updatedUser,
    });
  }),
);

/**
 * DELETE /api/users/:id
 * Soft delete / deactivate user
 * Super admin only
 */
router.delete(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN'),
  requireAuth,
  validate({ params: userIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params as unknown as { id: string };

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Prevent deleting self
    if (req.user.id === id) {
      throw new ValidationError('You cannot deactivate your own account');
    }

    // Soft delete: deactivate user
    await prisma.user.update({
      where: { id },
      data: { isActive: false },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.STATUS_CHANGE,
      entity: 'User',
      entityId: id,
      details: {
        action: 'deactivated',
        userEmail: user.email,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'User deactivated successfully',
    });
  }),
);

/**
 * POST /api/users/:id/reset-password
 * Admin resets user's password
 * Admin only
 */
router.post(
  '/:id/reset-password',
  authenticate,
  authorize('SUPER_ADMIN', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ params: userIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params as unknown as { id: string };

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // SCHOOL_ADMIN can only reset passwords for users in their school
    if (req.user.role === UserRole.SCHOOL_ADMIN && user.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You can only reset passwords for users in your school');
    }

    // Generate new temporary password
    const tempPassword = generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    // Update password
    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.PASSWORD_CHANGE,
      entity: 'User',
      entityId: id,
      details: {
        action: 'password_reset_by_admin',
        userEmail: user.email,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Password reset successfully',
      data: {
        userId: id,
        temporaryPassword: tempPassword,
        passwordChangeRequired: true,
      },
    });
  }),
);

export default router;
