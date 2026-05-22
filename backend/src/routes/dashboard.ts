import { Router, Request, Response } from 'express';
import prisma from '../config/database.js';
import { asyncHandler, UnauthorizedError, ForbiddenError } from '../middleware/errorHandler.js';
import { authenticate, authorize, requireAuth } from '../middleware/auth.js';
import { UserRole } from '../types/express.js';

const router = Router();

const requireSchoolAuth = (req: Request, res: Response, next: Function) => {
  if (!req.user) {
    return next(new UnauthorizedError('User not authenticated'));
  }
  if (!req.user.schoolId) {
    return next(new ForbiddenError('You must belong to a school to access this resource'));
  }
  next();
};

router.get(
  '/stats',
  authenticate,
  requireAuth,
  authorize(UserRole.SUPER_ADMIN, UserRole.SCHOOL_ADMIN, UserRole.HEAD_OF_DEPARTMENT, UserRole.BURSAR, UserRole.REGISTRAR),
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user?.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const schoolId = req.user.schoolId;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [totalStudents, totalTeachers, totalClasses, pendingAdmissions, highRiskStudents, upcomingEvents, feeAccounts, todayAttendance] =
      await Promise.all([
        prisma.student.count({ where: { schoolId } }),
        prisma.teacher.count({ where: { schoolId } }),
        prisma.class.count({ where: { schoolId } }),
        prisma.admission.count({
          where: {
            schoolId,
            status: {
              in: ['INQUIRY', 'DOCUMENTS_PENDING', 'APPROVED'],
            },
          },
        }),
        prisma.riskFlag.count({
          where: {
            student: { schoolId },
            severity: { in: ['HIGH', 'CRITICAL'] },
          },
        }),
        prisma.event.count({
          where: {
            schoolId,
            startDate: { gte: today },
          },
        }),
        prisma.studentFeeAccount.findMany({
          where: {
            student: { schoolId },
          },
          select: {
            balance: true,
          },
        }),
        prisma.attendanceEntry.findMany({
          where: {
            attendanceRecord: {
              date: {
                gte: today,
                lt: tomorrow,
              },
              class: { schoolId },
            },
          },
          select: {
            status: true,
          },
        }),
      ]);

    const outstandingFees = feeAccounts.reduce((sum, account) => sum + Number(account.balance), 0);
    const presentCount = todayAttendance.filter((entry) => entry.status === 'PRESENT').length;
    const presentToday = todayAttendance.length > 0 ? Math.round((presentCount / todayAttendance.length) * 100) : 0;

    res.status(200).json({
      success: true,
      data: {
        totalStudents,
        totalTeachers,
        totalClasses,
        presentToday,
        pendingAdmissions,
        outstandingFees,
        highRiskStudents,
        upcomingEvents,
      },
    });
  }),
);

export default router;
