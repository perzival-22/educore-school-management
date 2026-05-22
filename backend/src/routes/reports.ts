import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { stringify } from 'csv-stringify/sync';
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

const dateRangeQuerySchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;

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
 * GET /api/reports/attendance
 * Attendance summary by class and date range
 * Returns: class name, total days, avg present%, avg absent%
 * Requires: auth, admin only
 */
router.get(
  '/attendance',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ query: dateRangeQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const startDate = (req.query as unknown as DateRangeQuery).startDate;
    const endDate = (req.query as unknown as DateRangeQuery).endDate;

    const classes = await prisma.class.findMany({
      where: { schoolId: req.user.schoolId },
      select: {
        id: true,
        name: true,
        attendanceRecords: {
          where: {
            date: {
              gte: startDate ? new Date(startDate) : undefined,
              lte: endDate ? new Date(endDate) : undefined,
            },
          },
          select: {
            id: true,
            date: true,
            entries: {
              select: {
                status: true,
              },
            },
          },
        },
      },
    });

    const report = classes.map((classItem) => {
      let totalPresent = 0;
      let totalAbsent = 0;
      let totalDays = 0;

      classItem.attendanceRecords.forEach((record) => {
        totalDays++;
        record.entries.forEach((entry) => {
          if (entry.status === 'PRESENT') {
            totalPresent++;
          } else if (entry.status === 'ABSENT') {
            totalAbsent++;
          }
        });
      });

      const totalEntries = totalPresent + totalAbsent;
      const avgPresentPercent = totalEntries > 0 ? ((totalPresent / totalEntries) * 100).toFixed(2) : '0';
      const avgAbsentPercent = totalEntries > 0 ? ((totalAbsent / totalEntries) * 100).toFixed(2) : '0';

      return {
        className: classItem.name,
        totalDays,
        totalStudents: classItem.attendanceRecords[0]?.entries.length || 0,
        presentPercent: avgPresentPercent,
        absentPercent: avgAbsentPercent,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        report,
        dateRange: {
          startDate,
          endDate,
        },
      },
    });
  }),
);

/**
 * GET /api/reports/finance
 * Finance summary: total expected, collected, outstanding by class
 * Arrears list
 * Requires: auth, admin/bursar only
 */
router.get(
  '/finance',
  authenticate,
  requireAuth,
  authorize(UserRole.BURSAR, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const currentYear = await prisma.academicYear.findFirst({
      where: {
        isCurrent: true,
        schoolId: req.user.schoolId,
      },
    });

    const feeAccounts = await prisma.studentFeeAccount.findMany({
      where: {
        student: { schoolId: req.user.schoolId },
        academicYearId: currentYear?.id,
      },
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            admissionNumber: true,
            currentClass: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    // Group by class
    const byClass: Record<string, {
      className: string;
      totalExpected: number;
      totalCollected: number;
      totalOutstanding: number;
    }> = {};

    const arrears: Array<{
      studentName: string;
      admissionNumber: string;
      className: string;
      balance: number;
    }> = [];

    feeAccounts.forEach((account) => {
      const className = account.student.currentClass?.name || 'No Class';
      const expected = Number(account.expectedAmount);
      const balance = Number(account.balance);
      const collected = expected - balance;

      if (!byClass[className]) {
        byClass[className] = {
          className,
          totalExpected: 0,
          totalCollected: 0,
          totalOutstanding: 0,
        };
      }

      byClass[className].totalExpected += expected;
      byClass[className].totalCollected += collected;
      byClass[className].totalOutstanding += balance;

      if (balance > 0) {
        arrears.push({
          studentName: `${account.student.firstName} ${account.student.lastName}`,
          admissionNumber: account.student.admissionNumber,
          className,
          balance,
        });
      }
    });

    res.status(200).json({
      success: true,
      data: {
        byClass: Object.values(byClass),
        arrears: arrears.sort((a, b) => b.balance - a.balance),
        academicYear: currentYear?.name || 'Current',
      },
    });
  }),
);

/**
 * GET /api/reports/grades
 * Grade performance by class and subject
 * Averages, pass rates
 * Requires: auth, admin/teacher only
 */
router.get(
  '/grades',
  authenticate,
  requireAuth,
  authorize(UserRole.TEACHER, UserRole.HEAD_OF_DEPARTMENT, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const currentTerm = await prisma.term.findFirst({
      where: { isCurrent: true },
    });

    const grades = await prisma.gradeItem.findMany({
      where: {
        student: { schoolId: req.user.schoolId },
        termId: currentTerm?.id,
      },
      include: {
        student: {
          select: {
            id: true,
            currentClass: {
              select: {
                name: true,
              },
            },
          },
        },
        subject: {
          select: {
            name: true,
          },
        },
      },
    });

    // Group by class and subject
    const byClassSubject: Record<string, Record<string, {
      subject: string;
      class: string;
      average: number;
      passRate: number;
      studentCount: number;
    }>> = {};

    grades.forEach((grade) => {
      const className = grade.student.currentClass?.name || 'No Class';
      const subjectName = grade.subject.name;
      const key = `${className}-${subjectName}`;

      if (!byClassSubject[key]) {
        byClassSubject[key] = {};
      }

      if (!byClassSubject[key][key]) {
        byClassSubject[key][key] = {
          subject: subjectName,
          class: className,
          average: 0,
          passRate: 0,
          studentCount: 0,
        };
      }
    });

    // Calculate averages and pass rates
    const report: Array<{
      subject: string;
      class: string;
      average: string;
      passRate: string;
      studentCount: number;
    }> = [];

    Object.values(byClassSubject).forEach((subjects) => {
      Object.values(subjects).forEach((item) => {
        const gradesBySubjectClass = grades.filter(
          (g) =>
            g.subject.name === item.subject &&
            (g.student.currentClass?.name || 'No Class') === item.class,
        );

        let totalScore = 0;
        let passCount = 0;
        const validGrades = gradesBySubjectClass.filter((g) => g.totalScore !== null);

        validGrades.forEach((g) => {
          if (g.totalScore !== null) {
            totalScore += g.totalScore;
            if (g.totalScore >= 50) {
              passCount++;
            }
          }
        });

        const average = validGrades.length > 0 ? (totalScore / validGrades.length).toFixed(2) : '0';
        const passRate = validGrades.length > 0 ? ((passCount / validGrades.length) * 100).toFixed(2) : '0';

        report.push({
          subject: item.subject,
          class: item.class,
          average,
          passRate: `${passRate}%`,
          studentCount: validGrades.length,
        });
      });
    });

    res.status(200).json({
      success: true,
      data: {
        report,
        term: currentTerm?.name || 'Current Term',
      },
    });
  }),
);

/**
 * GET /api/reports/admissions
 * Admissions pipeline: counts by status
 * Requires: auth, admin/registrar only
 */
router.get(
  '/admissions',
  authenticate,
  requireAuth,
  authorize(UserRole.REGISTRAR, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const statuses = ['INQUIRY', 'DOCUMENTS_PENDING', 'APPROVED', 'ENROLLED', 'WITHDRAWN', 'REJECTED'];
    const report: Array<{ status: string; count: number }> = [];

    for (const status of statuses) {
      const count = await prisma.admission.count({
        where: {
          schoolId: req.user.schoolId,
          status: status as any,
        },
      });

      report.push({
        status,
        count,
      });
    }

    res.status(200).json({
      success: true,
      data: {
        report,
      },
    });
  }),
);

/**
 * GET /api/reports/export/attendance
 * CSV export of attendance data
 * Requires: auth, admin only
 */
router.get(
  '/export/attendance',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ query: dateRangeQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const startDate = (req.query as unknown as DateRangeQuery).startDate;
    const endDate = (req.query as unknown as DateRangeQuery).endDate;

    const records = await prisma.attendanceEntry.findMany({
      where: {
        student: { schoolId: req.user.schoolId },
        attendanceRecord: {
          date: {
            gte: startDate ? new Date(startDate) : undefined,
            lte: endDate ? new Date(endDate) : undefined,
          },
        },
      },
      include: {
        student: {
          select: {
            firstName: true,
            lastName: true,
            admissionNumber: true,
            currentClass: {
              select: {
                name: true,
              },
            },
          },
        },
        attendanceRecord: {
          select: {
            date: true,
          },
        },
      },
      orderBy: {
        attendanceRecord: {
          date: 'asc',
        },
      },
    });

    const csvData = records.map((record) => ({
      admissionNumber: record.student.admissionNumber,
      studentName: `${record.student.firstName} ${record.student.lastName}`,
      className: record.student.currentClass?.name || 'No Class',
      date: new Date(record.attendanceRecord.date).toISOString().split('T')[0],
      status: record.status,
      notes: record.notes || '',
    }));

    const csv = stringify(csvData, {
      header: true,
      columns: ['admissionNumber', 'studentName', 'className', 'date', 'status', 'notes'],
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="attendance_export.csv"');
    res.send(csv);

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.EXPORT,
      entity: 'AttendanceReport',
      entityId: 'csv',
      ipAddress: req.ip,
    });
  }),
);

/**
 * GET /api/reports/export/finance
 * CSV export of finance data
 * Requires: auth, admin/bursar only
 */
router.get(
  '/export/finance',
  authenticate,
  requireAuth,
  authorize(UserRole.BURSAR, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const currentYear = await prisma.academicYear.findFirst({
      where: {
        isCurrent: true,
        schoolId: req.user.schoolId,
      },
    });

    const feeAccounts = await prisma.studentFeeAccount.findMany({
      where: {
        student: { schoolId: req.user.schoolId },
        academicYearId: currentYear?.id,
      },
      include: {
        student: {
          select: {
            firstName: true,
            lastName: true,
            admissionNumber: true,
            currentClass: {
              select: {
                name: true,
              },
            },
          },
        },
        payments: true,
      },
      orderBy: {
        student: {
          admissionNumber: 'asc',
        },
      },
    });

    const csvData = feeAccounts.map((account) => {
      const totalPaid = account.payments.reduce((sum, p) => sum + Number(p.amount), 0);

      return {
        admissionNumber: account.student.admissionNumber,
        studentName: `${account.student.firstName} ${account.student.lastName}`,
        className: account.student.currentClass?.name || 'No Class',
        expectedAmount: Number(account.expectedAmount).toFixed(2),
        paid: totalPaid.toFixed(2),
        balance: Number(account.balance).toFixed(2),
        discount: Number(account.discount).toFixed(2),
      };
    });

    const csv = stringify(csvData, {
      header: true,
      columns: ['admissionNumber', 'studentName', 'className', 'expectedAmount', 'paid', 'balance', 'discount'],
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="finance_export.csv"');
    res.send(csv);

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.EXPORT,
      entity: 'FinanceReport',
      entityId: 'csv',
      ipAddress: req.ip,
    });
  }),
);

/**
 * GET /api/reports/export/students
 * CSV export of student data
 * Requires: auth, admin only
 */
router.get(
  '/export/students',
  authenticate,
  requireAuth,
  authorize(UserRole.REGISTRAR, UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const students = await prisma.student.findMany({
      where: { schoolId: req.user.schoolId },
      include: {
        currentClass: {
          select: {
            name: true,
          },
        },
        guardians: {
          include: {
            guardian: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
              },
            },
          },
        },
      },
      orderBy: {
        admissionNumber: 'asc',
      },
    });

    const csvData = students.map((student) => {
      const primaryGuardian = student.guardians.find((g) => g.isPrimary);
      const guardian = primaryGuardian?.guardian;

      return {
        admissionNumber: student.admissionNumber,
        firstName: student.firstName,
        lastName: student.lastName,
        gender: student.gender,
        dateOfBirth: new Date(student.dateOfBirth).toISOString().split('T')[0],
        className: student.currentClass?.name || 'No Class',
        enrollmentStatus: student.enrollmentStatus,
        guardianName: guardian ? `${guardian.firstName} ${guardian.lastName}` : '',
        guardianEmail: guardian?.email || '',
        guardianPhone: guardian?.phone || '',
      };
    });

    const csv = stringify(csvData, {
      header: true,
      columns: ['admissionNumber', 'firstName', 'lastName', 'gender', 'dateOfBirth', 'className', 'enrollmentStatus', 'guardianName', 'guardianEmail', 'guardianPhone'],
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="students_export.csv"');
    res.send(csv);

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.EXPORT,
      entity: 'StudentReport',
      entityId: 'csv',
      ipAddress: req.ip,
    });
  }),
);

export default router;
