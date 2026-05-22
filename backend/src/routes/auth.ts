import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import prisma from '../config/database.js';
import { asyncHandler, UnauthorizedError, ValidationError } from '../middleware/errorHandler.js';
import {
  authenticate,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  requireAuth,
} from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import logger from '../utils/logger.js';
import { writeAuditLog, AuditAction } from '../utils/auditLog.js';

const router = Router();

// Zod Schemas
const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string().min(8, 'Confirmation password is required'),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

type LoginRequest = z.infer<typeof loginSchema>;
type RefreshTokenRequest = z.infer<typeof refreshTokenSchema>;
type ChangePasswordRequest = z.infer<typeof changePasswordSchema>;

// Constants for account lockout
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 15;

/**
 * Helper function to track failed login attempts
 * Uses the User model counters and lock timestamp
 */
async function recordFailedLoginAttempt(email: string, _ipAddress?: string): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        failedLoginAttempts: true,
      },
    });

    if (!user) {
      return;
    }

    const failedLoginAttempts = user.failedLoginAttempts + 1;

    await prisma.user.update({
      where: { email },
      data: {
        failedLoginAttempts,
        lockedUntil:
          failedLoginAttempts >= MAX_LOGIN_ATTEMPTS
            ? new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60 * 1000)
            : null,
      },
    });
  } catch (error) {
    logger.error('Failed to record login attempt', error);
  }
}

/**
 * Helper function to check if user account is locked
 */
async function isAccountLocked(email: string): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        failedLoginAttempts: true,
        lockedUntil: true,
      },
    });

    if (!user?.lockedUntil) {
      return false;
    }

    if (user.lockedUntil > new Date()) {
      return true;
    }

    await prisma.user.update({
      where: { email },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    return false;
  } catch (error) {
    logger.error('Failed to check account lock status', error);
    return false;
  }
}

/**
 * Helper function to clear failed login attempts after successful login
 */
async function clearFailedLoginAttempts(email: string): Promise<void> {
  try {
    await prisma.user.update({
      where: { email },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  } catch (error) {
    logger.error('Failed to clear login attempts', error);
  }
}

/**
 * POST /api/auth/login
 * Login with email and password
 * Returns user info, access token, and refresh token
 */
router.post(
  '/login',
  validate({ body: loginSchema }),
  asyncHandler(async (req: Request<{}, {}, LoginRequest>, res: Response) => {
    const { email, password } = req.body;
    const ipAddress = req.ip;

    // Check if account is locked
    const locked = await isAccountLocked(email);
    if (locked) {
      await recordFailedLoginAttempt(email, ipAddress);
      throw new UnauthorizedError(
        'Account is locked due to too many failed login attempts. Please try again in 15 minutes.',
      );
    }

    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      await recordFailedLoginAttempt(email, ipAddress);
      throw new UnauthorizedError('Invalid email or password');
    }

    // Check if user is active
    if (!user.isActive) {
      await recordFailedLoginAttempt(email, ipAddress);
      throw new UnauthorizedError('User account is deactivated');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      await recordFailedLoginAttempt(email, ipAddress);
      throw new UnauthorizedError('Invalid email or password');
    }

    // Clear failed attempts on successful login
    await clearFailedLoginAttempts(email);

    // Generate tokens
    const accessToken = generateAccessToken({
      id: user.id,
      email: user.email,
      role: user.role,
      schoolId: user.schoolId,
      firstName: user.firstName,
      lastName: user.lastName,
    });

    const refreshToken = generateRefreshToken({
      id: user.id,
      email: user.email,
      role: user.role,
      schoolId: user.schoolId,
      firstName: user.firstName,
      lastName: user.lastName,
    });

    // Audit log
    await writeAuditLog({
      userId: user.id,
      action: AuditAction.LOGIN,
      entity: 'User',
      entityId: user.id,
      ipAddress,
    });

    // Update last login timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    res.status(200).json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          schoolId: user.schoolId,
          isActive: user.isActive,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
        tokens: {
          accessToken,
          refreshToken,
          expiresIn: 3600, // 1 hour in seconds
        },
      },
    });
  }),
);

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token
 */
router.post(
  '/refresh',
  validate({ body: refreshTokenSchema }),
  asyncHandler(async (req: Request<{}, {}, RefreshTokenRequest>, res: Response) => {
    const { refreshToken } = req.body;

    const decoded = verifyRefreshToken(refreshToken);

    // Fetch fresh user data to ensure they still exist and are active
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError('User not found or inactive');
    }

    // Generate new access token
    const newAccessToken = generateAccessToken({
      id: user.id,
      email: user.email,
      role: user.role,
      schoolId: user.schoolId,
      firstName: user.firstName,
      lastName: user.lastName,
    });

    res.status(200).json({
      success: true,
      data: {
        accessToken: newAccessToken,
        expiresIn: 3600,
      },
    });
  }),
);

/**
 * POST /api/auth/logout
 * Logout user and invalidate session
 * Requires authentication
 */
router.post(
  '/logout',
  authenticate,
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.LOGOUT,
      entity: 'User',
      entityId: req.user.id,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  }),
);

/**
 * POST /api/auth/change-password
 * Change user password
 * Requires authentication
 */
router.post(
  '/change-password',
  authenticate,
  requireAuth,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req: Request<{}, {}, ChangePasswordRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { currentPassword, newPassword } = req.body;

    // Fetch user with password hash
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(currentPassword, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    // Hash new password
    const hashedNewPassword = await bcrypt.hash(newPassword, 10);

    // Update password
    await prisma.user.update({
      where: { id: req.user.id },
      data: { password: hashedNewPassword },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.PASSWORD_CHANGE,
      entity: 'User',
      entityId: req.user.id,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  }),
);

/**
 * GET /api/auth/me
 * Get current authenticated user's profile
 * Requires authentication
 */
router.get(
  '/me',
  authenticate,
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        schoolId: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        lastLogin: true,
      },
    });

    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  }),
);

export default router;
