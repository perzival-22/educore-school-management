import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { UnauthorizedError, ForbiddenError } from './errorHandler.js';
import { AuthUser, UserRole } from '../types/express.js';
import logger from '../utils/logger.js';

/**
 * Verify and decode JWT token from request
 * Extracts user information and attaches to req.user
 */
export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = extractToken(req);

    if (!token) {
      throw new UnauthorizedError('No authentication token provided');
    }

    const decoded = jwt.verify(token, config.jwt.secret) as AuthUser;
    req.user = decoded;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new UnauthorizedError('Invalid or expired token'));
    } else if (error instanceof UnauthorizedError) {
      next(error);
    } else {
      logger.error('Authentication error', error);
      next(new UnauthorizedError('Authentication failed'));
    }
  }
};

/**
 * Verify refresh token
 * Used for token refresh endpoints
 */
export const verifyRefreshToken = (token: string): AuthUser => {
  try {
    const decoded = jwt.verify(token, config.jwt.refreshSecret) as AuthUser;
    return decoded;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
    throw new UnauthorizedError('Token verification failed');
  }
};

/**
 * Extract JWT token from Authorization header or cookies
 */
export const extractToken = (req: Request): string | null => {
  // Check Authorization header (Bearer token)
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }

  // Check cookies (if httpOnly cookies are used)
  if (req.cookies?.accessToken) {
    return req.cookies.accessToken;
  }

  return null;
};

/**
 * Generate JWT access token
 */
export const generateAccessToken = (user: AuthUser): string => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      schoolId: user.schoolId,
      firstName: user.firstName,
      lastName: user.lastName,
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn as jwt.SignOptions['expiresIn'] },
  );
};

/**
 * Generate JWT refresh token
 */
export const generateRefreshToken = (user: AuthUser): string => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      schoolId: user.schoolId,
      firstName: user.firstName,
      lastName: user.lastName,
    },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiresIn as jwt.SignOptions['expiresIn'] },
  );
};

/**
 * Middleware to check if user has required roles (Role-Based Access Control)
 * Usage: app.delete('/users/:id', authorize('SUPER_ADMIN', 'SCHOOL_ADMIN'), handler)
 */
export const authorize = (...requiredRoles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('User not authenticated');
      }

      if (!requiredRoles.includes(req.user.role as UserRole)) {
        throw new ForbiddenError(
          `This action requires one of the following roles: ${requiredRoles.join(', ')}`,
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Middleware to check if user belongs to the same school
 * (unless user is SUPER_ADMIN)
 */
export const authorizeSchool = (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    // SUPER_ADMIN can access all schools
    if (req.user.role === UserRole.SUPER_ADMIN) {
      return next();
    }

    const requestedSchoolId = req.params.schoolId || req.body?.schoolId;

    if (!requestedSchoolId) {
      throw new ForbiddenError('School ID is required');
    }

    if (req.user.schoolId !== requestedSchoolId) {
      throw new ForbiddenError('You do not have access to this school');
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware to check if user owns the resource
 * Checks if req.user.id matches the resource owner
 */
export const authorizeOwner = (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    // SUPER_ADMIN can access any resource
    if (req.user.role === UserRole.SUPER_ADMIN) {
      return next();
    }

    const resourceOwnerId = req.params.userId || req.body?.userId;

    if (!resourceOwnerId) {
      throw new ForbiddenError('User ID is required');
    }

    if (req.user.id !== resourceOwnerId) {
      throw new ForbiddenError('You do not have permission to access this resource');
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware to check if user is authenticated
 * Throws UnauthorizedError if no user attached to request
 */
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) {
    return next(new UnauthorizedError('Authentication required'));
  }
  next();
};
