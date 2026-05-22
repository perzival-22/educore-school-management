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

const studentIdParamSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
});

const termIdParamSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
  termId: z.string().min(1, 'Term ID is required'),
});

const listQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
});

const termFilterQuerySchema = listQuerySchema.extend({
  termId: z.string().optional(),
});

type ListQuery = z.infer<typeof listQuerySchema>;
type TermFilterQuery = z.infer<typeof termFilterQuerySchema>;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Verify that the user is a parent linked to the student
 */
async function verifyParentChildLink(userId: string, studentId: string): Promise<boolean> {
  const guardian = await prisma.guardian.findUnique({
    where: { userId },
    include: {
      students: {
        where: {
          studentId,
        },
      },
    },
  });

  return !!guardian && guardian.students.length > 0;
}

function toMoney(value: unknown): number {
  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  if (value && typeof value === 'object' && 'toNumber' in value && typeof value.toNumber === 'function') {
    return value.toNumber();
  }

  return 0;
}

// ============================================================================
// ROUTES
// ============================================================================

/**
 * GET /api/parent/children
 * Get parent's linked children with basic info
 * Requires: auth, PARENT role
 */
router.get(
  '/children',
  authenticate,
  requireAuth,
  authorize(UserRole.PARENT),
  validate({ query: listQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListQuery).page || 1;
    const limit = (req.query as unknown as ListQuery).limit || 10;
    const skip = (page - 1) * limit;

    // Get guardian linked to this user
    const guardian = await prisma.guardian.findUnique({
      where: { userId: req.user.id },
      include: {
        students: {
          include: {
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                admissionNumber: true,
                gender: true,
                currentClass: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
                enrollmentStatus: true,
              },
            },
          },
          skip,
          take: limit,
        },
      },
    });

    if (!guardian) {
      throw new NotFoundError('Guardian profile not found');
    }

    const children = guardian.students.map((sg) => sg.student);
    const total = await prisma.studentGuardian.count({
      where: { guardianId: guardian.id },
    });

    res.status(200).json({
      success: true,
      data: {
        children,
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
 * GET /api/parent/children/:studentId
 * Get child detail with attendance summary, recent grades, fee balance, recent comments
 * Requires: auth, PARENT role, verify parent-child link
 */
router.get(
  '/children/:studentId',
  authenticate,
  requireAuth,
  authorize(UserRole.PARENT),
  validate({ params: studentIdParamSchema, query: termFilterQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId } = req.params;
    const { termId } = req.query as unknown as TermFilterQuery;

    // Verify parent-child link
    const isLinked = await verifyParentChildLink(req.user.id, studentId);
    if (!isLinked) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const [student, availableTerms] = await Promise.all([
      prisma.student.findUnique({
        where: { id: studentId },
        include: {
          currentClass: {
            select: {
              id: true,
              name: true,
              level: true,
              stream: true,
              classTeacher: {
                select: {
                  user: {
                    select: {
                      firstName: true,
                      lastName: true,
                    },
                  },
                },
              },
            },
          },
          guardians: {
            include: {
              guardian: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  relationship: true,
                  phone: true,
                  email: true,
                  address: true,
                },
              },
            },
            orderBy: { isPrimary: 'desc' },
          },
          enrollments: {
            include: {
              class: {
                select: {
                  id: true,
                  name: true,
                  level: true,
                  stream: true,
                },
              },
              academicYear: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
            orderBy: { enrolledAt: 'desc' },
          },
        },
      }),
      prisma.term.findMany({
        where: {
          academicYear: {
            schoolId: req.user.schoolId,
          },
        },
        include: {
          academicYear: {
            select: {
              id: true,
              name: true,
              isCurrent: true,
            },
          },
        },
        orderBy: [{ startDate: 'desc' }],
      }),
    ]);

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    const selectedTerm =
      (termId ? availableTerms.find((term) => term.id === termId) : undefined) ??
      availableTerms.find((term) => term.isCurrent) ??
      availableTerms[0];

    if (termId && !selectedTerm) {
      throw new NotFoundError('Term not found');
    }

    const selectedTermId = selectedTerm?.id;
    const termScopedWhere = selectedTermId ? { termId: selectedTermId } : {};
    const attendanceWhere = {
      studentId,
      ...(selectedTermId && {
        attendanceRecord: {
          termId: selectedTermId,
        },
      }),
    };

    const [attendanceEntries, recentGrades, feeAccounts, comments, upcomingEvents] = await Promise.all([
      prisma.attendanceEntry.findMany({
        where: attendanceWhere,
        select: {
          id: true,
          status: true,
          notes: true,
          attendanceRecord: {
            select: {
              date: true,
              term: {
                select: {
                  id: true,
                  name: true,
                },
              },
              class: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
        orderBy: {
          attendanceRecord: {
            date: 'desc',
          },
        },
      }),
      prisma.gradeItem.findMany({
        where: {
          studentId,
          ...termScopedWhere,
        },
        select: {
          id: true,
          subject: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          class: {
            select: {
              id: true,
              name: true,
            },
          },
          assignmentScore: true,
          catScore: true,
          midtermScore: true,
          finalScore: true,
          totalScore: true,
          grade: true,
          teacherComment: true,
          createdAt: true,
          term: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: [{ subject: { name: 'asc' } }],
      }),
      prisma.studentFeeAccount.findMany({
        where: {
          studentId,
          ...termScopedWhere,
        },
        include: {
          academicYear: {
            select: {
              id: true,
              name: true,
            },
          },
          term: {
            select: {
              id: true,
              name: true,
            },
          },
          payments: {
            select: {
              id: true,
              amount: true,
              paymentMethod: true,
              reference: true,
              paidAt: true,
            },
            orderBy: { paidAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.comment.findMany({
        where: {
          studentId,
          isVisibleToParent: true,
          ...termScopedWhere,
        },
        select: {
          id: true,
          content: true,
          type: true,
          createdAt: true,
          author: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      prisma.event.findMany({
        where: {
          schoolId: req.user.schoolId,
          isPublic: true,
          startDate: {
            gte: new Date(),
          },
        },
        select: {
          id: true,
          title: true,
          description: true,
          startDate: true,
          endDate: true,
          location: true,
        },
        orderBy: { startDate: 'asc' },
        take: 5,
      }),
    ]);

    const attendanceSummary = {
      present: attendanceEntries.filter((entry) => entry.status === 'PRESENT').length,
      absent: attendanceEntries.filter((entry) => entry.status === 'ABSENT').length,
      late: attendanceEntries.filter((entry) => entry.status === 'LATE').length,
      excused: attendanceEntries.filter((entry) => entry.status === 'EXCUSED').length,
      total: attendanceEntries.length,
      totalDays: attendanceEntries.length,
      attendancePercentage:
        attendanceEntries.length > 0
          ? Math.round(
              ((attendanceEntries.filter((entry) => entry.status === 'PRESENT').length +
                attendanceEntries.filter((entry) => entry.status === 'EXCUSED').length) /
                attendanceEntries.length) *
                100,
            )
          : 0,
    };

    const formattedFeeAccounts = feeAccounts.map((account) => {
      const totalPaid = account.payments.reduce((sum, payment) => sum + toMoney(payment.amount), 0);
      const expectedAmount = toMoney(account.expectedAmount);
      const balance = toMoney(account.balance);

      return {
        id: account.id,
        academicYear: account.academicYear,
        term: account.term,
        expectedAmount,
        amount: expectedAmount,
        discount: toMoney(account.discount),
        balance,
        totalPaid,
        paid: totalPaid,
        amountPaid: totalPaid,
        status: balance === 0 ? 'PAID' : totalPaid > 0 ? 'PARTIAL' : 'PENDING',
        payments: account.payments.map((payment) => ({
          id: payment.id,
          amount: toMoney(payment.amount),
          paymentMethod: payment.paymentMethod,
          reference: payment.reference,
          paidAt: payment.paidAt,
        })),
      };
    });

    const feeBalance = formattedFeeAccounts.reduce(
      (summary, account) => ({
        expectedAmount: summary.expectedAmount + account.expectedAmount,
        balance: summary.balance + account.balance,
        totalPaid: summary.totalPaid + account.totalPaid,
      }),
      { expectedAmount: 0, balance: 0, totalPaid: 0 },
    );

    const currentEnrollment =
      (selectedTerm
        ? student.enrollments.find((enrollment) => enrollment.academicYearId === selectedTerm.academicYearId)
        : undefined) ?? student.enrollments[0];

    res.status(200).json({
      success: true,
      data: {
        student: {
          id: student.id,
          firstName: student.firstName,
          lastName: student.lastName,
          admissionNumber: student.admissionNumber,
          gender: student.gender,
          dateOfBirth: student.dateOfBirth,
          currentClass: student.currentClass,
          currentClassId: student.currentClassId,
          sports: student.sports,
          enrollmentStatus: student.enrollmentStatus,
          enrollmentDate: currentEnrollment?.enrolledAt ?? student.createdAt,
          currentEnrollment,
          guardians: student.guardians.map((guardianLink) => ({
            id: guardianLink.guardian.id,
            firstName: guardianLink.guardian.firstName,
            lastName: guardianLink.guardian.lastName,
            relationship: guardianLink.guardian.relationship,
            phone: guardianLink.guardian.phone,
            email: guardianLink.guardian.email,
            address: guardianLink.guardian.address,
            isPrimary: guardianLink.isPrimary,
          })),
        },
        selectedTerm: selectedTerm
          ? {
              id: selectedTerm.id,
              name: selectedTerm.name,
              startDate: selectedTerm.startDate,
              endDate: selectedTerm.endDate,
              isCurrent: selectedTerm.isCurrent,
              academicYear: selectedTerm.academicYear,
            }
          : null,
        availableTerms: availableTerms.map((term) => ({
          id: term.id,
          name: term.name,
          startDate: term.startDate,
          endDate: term.endDate,
          isCurrent: term.isCurrent,
          academicYear: term.academicYear,
        })),
        attendanceSummary,
        recentGrades,
        feeBalance,
        feeAccounts: formattedFeeAccounts,
        recentComments: comments,
        upcomingEvents,
      },
    });
  }),
);

/**
 * GET /api/parent/children/:studentId/attendance
 * Child's attendance history
 * Requires: auth, PARENT role, verify parent-child link
 */
router.get(
  '/children/:studentId/attendance',
  authenticate,
  requireAuth,
  authorize(UserRole.PARENT),
  validate({ params: studentIdParamSchema, query: termFilterQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId } = req.params;

    // Verify parent-child link
    const isLinked = await verifyParentChildLink(req.user.id, studentId);
    if (!isLinked) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const page = (req.query as unknown as ListQuery).page || 1;
    const limit = (req.query as unknown as ListQuery).limit || 10;
    const termId = (req.query as unknown as TermFilterQuery).termId;
    const skip = (page - 1) * limit;
    const where = {
      studentId,
      ...(termId && {
        attendanceRecord: {
          termId,
        },
      }),
    };

    const attendance = await prisma.attendanceEntry.findMany({
      where,
      select: {
        id: true,
        status: true,
        notes: true,
        attendanceRecord: {
          select: {
            date: true,
            class: {
              select: {
                id: true,
                name: true,
              },
            },
            term: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        attendanceRecord: {
          date: 'desc',
        },
      },
      skip,
      take: limit,
    });

    const total = await prisma.attendanceEntry.count({ where });

    const formattedAttendance = attendance.map((a) => ({
      id: a.id,
      date: a.attendanceRecord.date,
      createdAt: a.attendanceRecord.date,
      attendanceRecord: a.attendanceRecord,
      status: a.status,
      notes: a.notes,
      remarks: a.notes,
    }));

    res.status(200).json({
      success: true,
      data: {
        attendance: formattedAttendance,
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
 * GET /api/parent/children/:studentId/grades
 * Child's grades by term
 * Requires: auth, PARENT role, verify parent-child link
 */
router.get(
  '/children/:studentId/grades',
  authenticate,
  requireAuth,
  authorize(UserRole.PARENT),
  validate({ params: studentIdParamSchema, query: termFilterQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId } = req.params;
    const termId = (req.query as unknown as TermFilterQuery).termId;

    // Verify parent-child link
    const isLinked = await verifyParentChildLink(req.user.id, studentId);
    if (!isLinked) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const grades = await prisma.gradeItem.findMany({
      where: {
        studentId,
        ...(termId && { termId }),
      },
      select: {
        id: true,
        subject: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        class: {
          select: {
            id: true,
            name: true,
          },
        },
        assignmentScore: true,
        catScore: true,
        midtermScore: true,
        finalScore: true,
        totalScore: true,
        grade: true,
        teacherComment: true,
        createdAt: true,
        term: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [
        { term: { startDate: 'desc' } },
        { subject: { name: 'asc' } },
      ],
    });

    res.status(200).json({
      success: true,
      data: {
        grades,
      },
    });
  }),
);

/**
 * GET /api/parent/children/:studentId/fees
 * Child's fee accounts and payment history
 * Requires: auth, PARENT role, verify parent-child link
 */
router.get(
  '/children/:studentId/fees',
  authenticate,
  requireAuth,
  authorize(UserRole.PARENT),
  validate({ params: studentIdParamSchema, query: termFilterQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId } = req.params;
    const termId = (req.query as unknown as TermFilterQuery).termId;

    // Verify parent-child link
    const isLinked = await verifyParentChildLink(req.user.id, studentId);
    if (!isLinked) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const feeAccounts = await prisma.studentFeeAccount.findMany({
      where: {
        studentId,
        ...(termId && { termId }),
      },
      include: {
        academicYear: {
          select: {
            id: true,
            name: true,
          },
        },
        term: {
          select: {
            id: true,
            name: true,
          },
        },
        payments: {
          select: {
            id: true,
            amount: true,
            paymentMethod: true,
            paidAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const formatted = feeAccounts.map((account) => {
      const totalPaid = account.payments.reduce((sum, p) => sum + Number(p.amount), 0);

      return {
        id: account.id,
        academicYear: account.academicYear,
        term: account.term,
        expectedAmount: toMoney(account.expectedAmount),
        amount: toMoney(account.expectedAmount),
        discount: toMoney(account.discount),
        balance: toMoney(account.balance),
        totalPaid,
        paid: totalPaid,
        amountPaid: totalPaid,
        status: toMoney(account.balance) === 0 ? 'PAID' : totalPaid > 0 ? 'PARTIAL' : 'PENDING',
        payments: account.payments.map((p) => ({
          id: p.id,
          amount: toMoney(p.amount),
          method: p.paymentMethod,
          paymentMethod: p.paymentMethod,
          date: p.paidAt,
          paidAt: p.paidAt,
        })),
      };
    });

    res.status(200).json({
      success: true,
      data: {
        feeAccounts: formatted,
      },
    });
  }),
);

/**
 * GET /api/parent/children/:studentId/report-card/:termId
 * Report card data for a specific term
 * Requires: auth, PARENT role, verify parent-child link
 */
router.get(
  '/children/:studentId/report-card/:termId',
  authenticate,
  requireAuth,
  authorize(UserRole.PARENT),
  validate({ params: termIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId, termId } = req.params;

    // Verify parent-child link
    const isLinked = await verifyParentChildLink(req.user.id, studentId);
    if (!isLinked) {
      throw new ForbiddenError('You do not have access to this student');
    }

    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNumber: true,
        currentClass: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    const term = await prisma.term.findUnique({
      where: { id: termId },
      select: {
        name: true,
        startDate: true,
        endDate: true,
      },
    });

    if (!term) {
      throw new NotFoundError('Term not found');
    }

    const grades = await prisma.gradeItem.findMany({
      where: {
        studentId,
        termId,
      },
      select: {
        subject: {
          select: {
            name: true,
          },
        },
        assignmentScore: true,
        catScore: true,
        midtermScore: true,
        finalScore: true,
        totalScore: true,
        grade: true,
        teacherComment: true,
      },
      orderBy: {
        subject: {
          name: 'asc',
        },
      },
    });

    const overallComments = await prisma.comment.findMany({
      where: {
        studentId,
        termId,
        isVisibleToParent: true,
      },
      select: {
        content: true,
        type: true,
        author: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: {
        student,
        term,
        grades,
        comments: overallComments,
      },
    });
  }),
);

/**
 * GET /api/parent/announcements
 * Public announcements visible to parents
 * Requires: auth, PARENT role
 */
router.get(
  '/announcements',
  authenticate,
  requireAuth,
  authorize(UserRole.PARENT),
  validate({ query: listQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListQuery).page || 1;
    const limit = (req.query as unknown as ListQuery).limit || 10;
    const skip = (page - 1) * limit;

    const total = await prisma.announcement.count({
      where: {
        schoolId: req.user.schoolId,
        isPublic: true,
      },
    });

    const announcements = await prisma.announcement.findMany({
      where: {
        schoolId: req.user.schoolId,
        isPublic: true,
      },
      select: {
        id: true,
        title: true,
        content: true,
        publishedAt: true,
        author: {
          select: {
            firstName: true,
            lastName: true,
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
 * GET /api/parent/events
 * Public events visible to parents
 * Requires: auth, PARENT role
 */
router.get(
  '/events',
  authenticate,
  requireAuth,
  authorize(UserRole.PARENT),
  validate({ query: listQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListQuery).page || 1;
    const limit = (req.query as unknown as ListQuery).limit || 10;
    const skip = (page - 1) * limit;

    const total = await prisma.event.count({
      where: {
        schoolId: req.user.schoolId,
        isPublic: true,
        startDate: {
          gte: new Date(),
        },
      },
    });

    const events = await prisma.event.findMany({
      where: {
        schoolId: req.user.schoolId,
        isPublic: true,
        startDate: {
          gte: new Date(),
        },
      },
      select: {
        id: true,
        title: true,
        description: true,
        startDate: true,
        endDate: true,
        location: true,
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

export default router;
