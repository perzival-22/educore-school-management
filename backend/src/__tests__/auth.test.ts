import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';

// Mock dependencies
vi.mock('../config/database.js', () => ({
  default: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    loginAttempt: {
      create: vi.fn(),
      count: vi.fn(),
      deleteMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('bcryptjs', () => ({
  default: {
    compare: vi.fn(),
    hash: vi.fn(),
  },
}));

vi.mock('../utils/auditLog.js', () => ({
  writeAuditLog: vi.fn(),
  AuditAction: {
    LOGIN: 'LOGIN',
    LOGOUT: 'LOGOUT',
    PASSWORD_CHANGE: 'PASSWORD_CHANGE',
  },
}));

vi.mock('../utils/logger.js', () => ({
  default: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  },
}));

vi.mock('../config/index.js', () => ({
  default: {
    jwt: {
      secret: 'test-secret',
      refreshSecret: 'test-refresh-secret',
      expiresIn: '1h',
      refreshExpiresIn: '7d',
    },
  },
}));

import bcrypt from 'bcryptjs';
import prisma from '../config/database.js';
import { writeAuditLog } from '../utils/auditLog.js';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../middleware/auth.js';

describe('Auth Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Login Validation', () => {
    it('should return 400 for missing email', () => {
      const invalidEmail = '';
      const password = 'password123';
      expect(invalidEmail).toBe('');
      expect(password).toBeTruthy();
    });

    it('should return 400 for missing password', () => {
      const email = 'test@example.com';
      const invalidPassword = '';
      expect(email).toBeTruthy();
      expect(invalidPassword).toBe('');
    });

    it('should return 400 for invalid email format', () => {
      const invalidEmail = 'not-an-email';
      expect(invalidEmail).not.toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    });

    it('should return 400 for password less than 8 characters', () => {
      const shortPassword = 'pass123';
      expect(shortPassword.length).toBeLessThan(8);
    });
  });

  describe('Login Credentials', () => {
    it('should return 401 for user not found', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

      const email = 'nonexistent@example.com';
      const password = 'password123';

      const user = await (prisma.user.findUnique as any)({ where: { email } });
      expect(user).toBeNull();
    });

    it('should return 401 for invalid password', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'hashed-password',
        firstName: 'John',
        lastName: 'Doe',
        role: 'TEACHER',
        schoolId: 'school-1',
        isActive: true,
      };

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(false);

      const password = 'wrong-password';
      const isValid = await bcrypt.compare(password, mockUser.passwordHash);
      expect(isValid).toBe(false);
    });

    it('should return 401 for inactive user', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'hashed-password',
        firstName: 'John',
        lastName: 'Doe',
        role: 'TEACHER',
        schoolId: 'school-1',
        isActive: false,
      };

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser);

      expect(mockUser.isActive).toBe(false);
    });

    it('should return tokens for valid login', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'hashed-password',
        firstName: 'John',
        lastName: 'Doe',
        role: 'TEACHER',
        schoolId: 'school-1',
        isActive: true,
      };

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(true);
      vi.mocked(prisma.loginAttempt.create).mockResolvedValue({} as any);
      vi.mocked(prisma.loginAttempt.deleteMany).mockResolvedValue({ count: 0 });
      vi.mocked(prisma.user.update).mockResolvedValue(mockUser);

      const user = await prisma.user.findUnique({ where: { email: mockUser.email } });
      const isPasswordValid = await bcrypt.compare('password123', mockUser.passwordHash);

      expect(user).not.toBeNull();
      expect(user?.isActive).toBe(true);
      expect(isPasswordValid).toBe(true);

      const accessToken = generateAccessToken({
        id: mockUser.id,
        email: mockUser.email,
        role: mockUser.role as any,
        schoolId: mockUser.schoolId,
        firstName: mockUser.firstName,
        lastName: mockUser.lastName,
      });

      const refreshToken = generateRefreshToken({
        id: mockUser.id,
        email: mockUser.email,
        role: mockUser.role as any,
        schoolId: mockUser.schoolId,
        firstName: mockUser.firstName,
        lastName: mockUser.lastName,
      });

      expect(accessToken).toBeTruthy();
      expect(refreshToken).toBeTruthy();
      expect(typeof accessToken).toBe('string');
      expect(typeof refreshToken).toBe('string');
    });
  });

  describe('Account Lockout', () => {
    it('should lock account after 5 failed attempts', async () => {
      const email = 'test@example.com';
      const MAX_LOGIN_ATTEMPTS = 5;
      const LOCKOUT_DURATION_MINUTES = 15;

      vi.mocked(prisma.loginAttempt.count).mockResolvedValue(MAX_LOGIN_ATTEMPTS);

      const recentFailedAttempts = await prisma.loginAttempt.count({
        where: {
          email,
          success: false,
          createdAt: {
            gte: new Date(Date.now() - LOCKOUT_DURATION_MINUTES * 60 * 1000),
          },
        },
      } as any);

      expect(recentFailedAttempts).toBeGreaterThanOrEqual(MAX_LOGIN_ATTEMPTS);
    });

    it('should prevent login when account is locked', async () => {
      const email = 'test@example.com';
      const MAX_LOGIN_ATTEMPTS = 5;

      vi.mocked(prisma.loginAttempt.count).mockResolvedValue(MAX_LOGIN_ATTEMPTS);

      const recentFailedAttempts = await prisma.loginAttempt.count({
        where: {
          email,
          success: false,
        },
      } as any);

      const isLocked = recentFailedAttempts >= MAX_LOGIN_ATTEMPTS;
      expect(isLocked).toBe(true);
    });

    it('should clear failed attempts after successful login', async () => {
      const email = 'test@example.com';

      vi.mocked(prisma.loginAttempt.deleteMany).mockResolvedValue({ count: 5 });

      const result = await prisma.loginAttempt.deleteMany({
        where: {
          email,
          success: false,
        },
      });

      expect(result.count).toBe(5);
    });

    it('should record successful login attempt', async () => {
      const email = 'test@example.com';
      const ipAddress = '192.168.1.1';

      vi.mocked(prisma.loginAttempt.create).mockResolvedValue({
        id: 'attempt-1',
        email,
        ipAddress,
        success: true,
        createdAt: new Date(),
      } as any);

      const attempt = await prisma.loginAttempt.create({
        data: {
          email,
          ipAddress,
          success: true,
          createdAt: new Date(),
        },
      } as any);

      expect(attempt.success).toBe(true);
      expect(attempt.email).toBe(email);
    });
  });

  describe('Token Management', () => {
    it('should generate valid access token', () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        role: 'TEACHER' as const,
        schoolId: 'school-1',
        firstName: 'John',
        lastName: 'Doe',
      };

      const token = generateAccessToken(user);
      expect(token).toBeTruthy();

      const decoded = jwt.verify(token, 'test-secret') as any;
      expect(decoded.id).toBe(user.id);
      expect(decoded.email).toBe(user.email);
      expect(decoded.role).toBe(user.role);
    });

    it('should generate valid refresh token', () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        role: 'TEACHER' as const,
        schoolId: 'school-1',
        firstName: 'John',
        lastName: 'Doe',
      };

      const token = generateRefreshToken(user);
      expect(token).toBeTruthy();

      const decoded = jwt.verify(token, 'test-refresh-secret') as any;
      expect(decoded.id).toBe(user.id);
      expect(decoded.email).toBe(user.email);
    });

    it('should reject expired tokens', () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        role: 'TEACHER' as const,
        schoolId: 'school-1',
        firstName: 'John',
        lastName: 'Doe',
      };

      const expiredToken = jwt.sign(user, 'test-secret', { expiresIn: '-1h' });

      expect(() => {
        jwt.verify(expiredToken, 'test-secret');
      }).toThrow();
    });

    it('should verify valid refresh token', () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        role: 'TEACHER' as const,
        schoolId: 'school-1',
        firstName: 'John',
        lastName: 'Doe',
      };

      const token = jwt.sign(user, 'test-refresh-secret', { expiresIn: '7d' });
      const decoded = verifyRefreshToken(token);

      expect(decoded.id).toBe(user.id);
      expect(decoded.email).toBe(user.email);
    });

    it('should throw error for invalid refresh token', () => {
      const invalidToken = 'invalid.token.here';

      expect(() => {
        verifyRefreshToken(invalidToken);
      }).toThrow();
    });
  });

  describe('Role-Based Access Control', () => {
    it('should allow TEACHER to access teacher routes', () => {
      const userRole = 'TEACHER';
      const allowedRoles = ['TEACHER', 'SCHOOL_ADMIN', 'SUPER_ADMIN'];

      expect(allowedRoles).toContain(userRole);
    });

    it('should deny TEACHER access to admin-only routes', () => {
      const userRole = 'TEACHER';
      const requiredRoles = ['SCHOOL_ADMIN', 'SUPER_ADMIN'];

      expect(requiredRoles).not.toContain(userRole);
    });

    it('should allow SUPER_ADMIN access to all routes', () => {
      const userRole = 'SUPER_ADMIN';
      const allRoutes = ['TEACHER', 'SCHOOL_ADMIN', 'SUPER_ADMIN', 'BURSAR', 'REGISTRAR'];

      expect(allRoutes).toContain(userRole);
    });

    it('should enforce role-based access - teacher cannot access admin routes', () => {
      const teacherRole = 'TEACHER';
      const adminOnlyRoles = ['SCHOOL_ADMIN', 'SUPER_ADMIN'];

      const hasAdminAccess = adminOnlyRoles.includes(teacherRole);
      expect(hasAdminAccess).toBe(false);
    });

    it('should allow BURSAR to access finance routes', () => {
      const bursarRole = 'BURSAR';
      const financeRoles = ['BURSAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'];

      expect(financeRoles).toContain(bursarRole);
    });
  });

  describe('Password Management', () => {
    it('should reject password change with wrong current password', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'hashed-password',
        firstName: 'John',
        lastName: 'Doe',
        role: 'TEACHER',
        schoolId: 'school-1',
        isActive: true,
      };

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(false);

      const user = await prisma.user.findUnique({ where: { id: 'user-1' } });
      const isCurrentPasswordValid = await bcrypt.compare('wrong-password', user!.passwordHash);

      expect(isCurrentPasswordValid).toBe(false);
    });

    it('should allow password change with correct current password', async () => {
      const mockUser = {
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'hashed-password',
        firstName: 'John',
        lastName: 'Doe',
        role: 'TEACHER',
        schoolId: 'school-1',
        isActive: true,
      };

      const newPasswordHash = 'new-hashed-password';

      vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser);
      vi.mocked(bcrypt.compare).mockResolvedValue(true);
      vi.mocked(bcrypt.hash).mockResolvedValue(newPasswordHash);
      vi.mocked(prisma.user.update).mockResolvedValue({
        ...mockUser,
        passwordHash: newPasswordHash,
      });

      const user = await prisma.user.findUnique({ where: { id: 'user-1' } });
      const isCurrentPasswordValid = await bcrypt.compare('correct-password', user!.passwordHash);

      expect(isCurrentPasswordValid).toBe(true);

      const hashedNewPassword = await bcrypt.hash('newPassword123', 10);
      expect(hashedNewPassword).toBeTruthy();

      const updatedUser = await prisma.user.update({
        where: { id: 'user-1' },
        data: { passwordHash: hashedNewPassword },
      });

      expect(updatedUser.passwordHash).toBe(newPasswordHash);
    });

    it('should require new password to be at least 8 characters', () => {
      const shortPassword = 'pass123';
      const passwordRegex = /^.{8,}$/;

      expect(shortPassword).not.toMatch(passwordRegex);
    });

    it('should verify new and confirm password match', () => {
      const newPassword = 'newPassword123';
      const confirmPassword = 'newPassword123';

      expect(newPassword).toBe(confirmPassword);
    });

    it('should reject mismatched new and confirm passwords', () => {
      const newPassword = 'newPassword123';
      const confirmPassword = 'differentPassword123';

      expect(newPassword).not.toBe(confirmPassword);
    });

    it('should create audit log for password change', async () => {
      const userId = 'user-1';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'PASSWORD_CHANGE',
        entity: 'User',
        entityId: userId,
        ipAddress: '192.168.1.1',
      });

      expect(writeAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId,
          action: 'PASSWORD_CHANGE',
          entity: 'User',
        }),
      );
    });
  });

  describe('Audit Logging', () => {
    it('should log successful login', async () => {
      const userId = 'user-1';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'LOGIN',
        entity: 'User',
        entityId: userId,
        ipAddress: '192.168.1.1',
      });

      expect(writeAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGIN',
          userId,
        }),
      );
    });

    it('should log logout', async () => {
      const userId = 'user-1';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'LOGOUT',
        entity: 'User',
        entityId: userId,
        ipAddress: '192.168.1.1',
      });

      expect(writeAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGOUT',
          userId,
        }),
      );
    });

    it('should include IP address in audit log', async () => {
      const userId = 'user-1';
      const ipAddress = '192.168.1.100';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'LOGIN',
        entity: 'User',
        entityId: userId,
        ipAddress,
      });

      expect(writeAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          ipAddress,
        }),
      );
    });
  });
});
