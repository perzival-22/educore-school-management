import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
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

const listRiskFlagsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  severity: z.string().optional(),
  isReviewed: z.string().optional(),
});

const reviewRiskFlagSchema = z.object({
  reviewNotes: z.string().min(1, 'Review notes are required'),
});

const riskFlagIdParamSchema = z.object({
  id: z.string().min(1, 'Risk flag ID is required'),
});

type ListRiskFlagsQuery = z.infer<typeof listRiskFlagsQuerySchema>;
type ReviewRiskFlagRequest = z.infer<typeof reviewRiskFlagSchema>;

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
// HELPER FUNCTIONS
// ============================================================================

interface RiskEvaluationResult {
  studentId: string;
  riskType: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  details: Record<string, unknown>;
}

/**
 * Evaluate chronic absenteeism for a student
 * >20% absent in current term = HIGH
 */
async function evaluateAbsenteeism(
  studentId: string,
  schoolId: string,
): Promise<RiskEvaluationResult | null> {
  try {
    // Get current term
    const currentTerm = await prisma.term.findFirst({
      where: { isCurrent: true },
      include: {
        academicYear: true,
      },
    });

    if (!currentTerm) {
      return null;
    }

    // Count total attendance records for the term
    const totalRecords = await prisma.attendanceEntry.count({
      where: {
        student: { id: studentId, schoolId },
        attendanceRecord: {
          termId: currentTerm.id,
        },
      },
    });

    if (totalRecords === 0) {
      return null;
    }

    // Count absences
    const absences = await prisma.attendanceEntry.count({
      where: {
        student: { id: studentId, schoolId },
        status: 'ABSENT',
        attendanceRecord: {
          termId: currentTerm.id,
        },
      },
    });

    const absenteeismRate = (absences / totalRecords) * 100;

    if (absenteeismRate > 20) {
      return {
        studentId,
        riskType: 'CHRONIC_ABSENTEEISM',
        severity: 'HIGH',
        details: {
          absenteeismRate: absenteeismRate.toFixed(2),
          absences,
          totalDays: totalRecords,
          term: currentTerm.name,
        },
      };
    }

    return null;
  } catch (error) {
    logger.error('Error evaluating absenteeism', error);
    return null;
  }
}

/**
 * Evaluate overdue fees
 * balance > 50% of expected = MEDIUM
 * balance > 80% of expected = HIGH
 */
async function evaluateOverdueFees(
  studentId: string,
  schoolId: string,
): Promise<RiskEvaluationResult | null> {
  try {
    // Get current academic year
    const currentYear = await prisma.academicYear.findFirst({
      where: { isCurrent: true },
    });

    if (!currentYear) {
      return null;
    }

    // Get fee accounts for the current year
    const feeAccounts = await prisma.studentFeeAccount.findMany({
      where: {
        student: { id: studentId, schoolId },
        academicYearId: currentYear.id,
      },
    });

    if (feeAccounts.length === 0) {
      return null;
    }

    // Calculate total balance and expected
    let totalBalance = 0;
    let totalExpected = 0;

    feeAccounts.forEach((account) => {
      totalExpected += Number(account.expectedAmount);
      totalBalance += Number(account.balance);
    });

    if (totalExpected === 0) {
      return null;
    }

    const balanceRate = (totalBalance / totalExpected) * 100;

    if (balanceRate > 80) {
      return {
        studentId,
        riskType: 'OVERDUE_FEES',
        severity: 'HIGH',
        details: {
          balanceRate: balanceRate.toFixed(2),
          balance: totalBalance.toFixed(2),
          expected: totalExpected.toFixed(2),
        },
      };
    }

    if (balanceRate > 50) {
      return {
        studentId,
        riskType: 'OVERDUE_FEES',
        severity: 'MEDIUM',
        details: {
          balanceRate: balanceRate.toFixed(2),
          balance: totalBalance.toFixed(2),
          expected: totalExpected.toFixed(2),
        },
      };
    }

    return null;
  } catch (error) {
    logger.error('Error evaluating overdue fees', error);
    return null;
  }
}

/**
 * Evaluate falling grades
 * average < 35 = HIGH
 * average < 50 = MEDIUM
 */
async function evaluateFallingGrades(
  studentId: string,
  schoolId: string,
): Promise<RiskEvaluationResult | null> {
  try {
    // Get current term
    const currentTerm = await prisma.term.findFirst({
      where: { isCurrent: true },
    });

    if (!currentTerm) {
      return null;
    }

    // Get grade items for the current term
    const grades = await prisma.gradeItem.findMany({
      where: {
        student: { id: studentId, schoolId },
        termId: currentTerm.id,
      },
    });

    if (grades.length === 0) {
      return null;
    }

    // Calculate average
    let totalScore = 0;
    let count = 0;

    grades.forEach((grade) => {
      if (grade.totalScore !== null) {
        totalScore += grade.totalScore;
        count++;
      }
    });

    if (count === 0) {
      return null;
    }

    const average = totalScore / count;

    if (average < 35) {
      return {
        studentId,
        riskType: 'FALLING_GRADES',
        severity: 'HIGH',
        details: {
          average: average.toFixed(2),
          subjectsCount: grades.length,
          term: currentTerm.name,
        },
      };
    }

    if (average < 50) {
      return {
        studentId,
        riskType: 'FALLING_GRADES',
        severity: 'MEDIUM',
        details: {
          average: average.toFixed(2),
          subjectsCount: grades.length,
          term: currentTerm.name,
        },
      };
    }

    return null;
  } catch (error) {
    logger.error('Error evaluating grades', error);
    return null;
  }
}

// ============================================================================
// ROUTES
// ============================================================================

/**
 * GET /api/risk/flags
 * List risk flags with severity and review filters
 * Include student name and class
 * Requires: auth, admin only
 */
router.get(
  '/flags',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ query: listRiskFlagsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = (req.query as unknown as ListRiskFlagsQuery).page || 1;
    const limit = (req.query as unknown as ListRiskFlagsQuery).limit || 10;
    const severity = (req.query as unknown as ListRiskFlagsQuery).severity;
    const isReviewedStr = (req.query as unknown as ListRiskFlagsQuery).isReviewed;

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      student: {
        schoolId: req.user.schoolId,
      },
    };

    if (severity) {
      where.severity = severity;
    }

    if (isReviewedStr !== undefined) {
      where.isReviewed = isReviewedStr === 'true';
    }

    const total = await prisma.riskFlag.count({ where });

    const flags = await prisma.riskFlag.findMany({
      where,
      select: {
        id: true,
        student: {
          select: {
            id: true,
            schoolId: true,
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
        reason: true,
        severity: true,
        details: true,
        isReviewed: true,
        flaggedAt: true,
        reviewNotes: true,
        resolvedAt: true,
        reviewedBy: {
          select: {
            id: true,
            schoolId: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [{ severity: 'desc' }, { flaggedAt: 'desc' }],
      skip,
      take: limit,
    });

    res.status(200).json({
      success: true,
      data: {
        flags,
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
 * GET /api/risk/flags/:id
 * Get risk flag details with supporting data
 * Requires: auth, admin only
 */
router.get(
  '/flags/:id',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: riskFlagIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;

    const flag = await prisma.riskFlag.findUnique({
      where: { id },
      include: {
        student: {
          select: {
            id: true,
            schoolId: true,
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
            guardians: {
              select: {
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
        },
        reviewedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });

    if (!flag) {
      throw new NotFoundError('Risk flag not found');
    }

    if (flag.student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this flag');
    }

    res.status(200).json({
      success: true,
      data: flag,
    });
  }),
);

/**
 * PUT /api/risk/flags/:id/review
 * Mark flag as reviewed with notes
 * Requires: auth, admin only
 */
router.put(
  '/flags/:id/review',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  validate({ params: riskFlagIdParamSchema, body: reviewRiskFlagSchema }),
  asyncHandler(async (req: Request<{ id: string }, {}, ReviewRiskFlagRequest>, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params;
    const { reviewNotes } = req.body;

    const flag = await prisma.riskFlag.findUnique({
      where: { id },
      include: {
        student: true,
      },
    });

    if (!flag) {
      throw new NotFoundError('Risk flag not found');
    }

    if (flag.student.schoolId !== req.user.schoolId) {
      throw new ForbiddenError('You do not have access to this flag');
    }

    const updated = await prisma.riskFlag.update({
      where: { id },
      data: {
        isReviewed: true,
        reviewNotes,
        reviewedByUserId: req.user.id,
      },
      include: {
        student: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
        reviewedBy: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.APPROVE,
      entity: 'RiskFlag',
      entityId: id,
      details: {
        studentId: flag.studentId,
        reviewNotes,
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
 * POST /api/risk/evaluate
 * Trigger risk evaluation for all students
 * Creates/updates RiskFlag records based on rules
 * Requires: auth, admin only
 */
router.post(
  '/evaluate',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    // Get all active students in the school
    const students = await prisma.student.findMany({
      where: {
        schoolId: req.user.schoolId,
        enrollmentStatus: 'ACTIVE',
      },
      select: { id: true },
    });

    const evaluationResults: RiskEvaluationResult[] = [];
    let flagsCreated = 0;
    let flagsUpdated = 0;

    // Evaluate each student
    for (const student of students) {
      const risks: RiskEvaluationResult[] = [];

      // Run evaluations
      const absenteeism = await evaluateAbsenteeism(student.id, req.user.schoolId);
      if (absenteeism) risks.push(absenteeism);

      const fees = await evaluateOverdueFees(student.id, req.user.schoolId);
      if (fees) risks.push(fees);

      const grades = await evaluateFallingGrades(student.id, req.user.schoolId);
      if (grades) risks.push(grades);

      // If multiple concerns, escalate severity
      if (risks.length > 1) {
        risks.forEach((risk) => {
          if (risk.severity !== 'CRITICAL') {
            if (risk.severity === 'MEDIUM') {
              risk.severity = 'HIGH';
            } else if (risk.severity === 'LOW') {
              risk.severity = 'MEDIUM';
            }
          }
        });
      }

      // Create or update risk flags
      for (const risk of risks) {
        evaluationResults.push(risk);

        // Check if flag already exists
        const existingFlag = await prisma.riskFlag.findFirst({
          where: {
            studentId: student.id,
            reason: risk.riskType,
            resolvedAt: null,
          },
        });

        if (existingFlag) {
          // Update existing flag
          await prisma.riskFlag.update({
            where: { id: existingFlag.id },
            data: {
              severity: risk.severity,
              details: risk.details as Prisma.InputJsonObject,
              updatedAt: new Date(),
            },
          });
          flagsUpdated++;
        } else {
          // Create new flag
          await prisma.riskFlag.create({
            data: {
              studentId: student.id,
              reason: risk.riskType,
              severity: risk.severity,
              details: risk.details as Prisma.InputJsonObject,
            },
          });
          flagsCreated++;
        }
      }
    }

    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'RiskEvaluation',
      entityId: 'batch',
      details: {
        studentsEvaluated: students.length,
        flagsCreated,
        flagsUpdated,
        totalRisks: evaluationResults.length,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      data: {
        summary: {
          studentsEvaluated: students.length,
          flagsCreated,
          flagsUpdated,
          totalRisks: evaluationResults.length,
        },
        results: evaluationResults,
      },
    });
  }),
);

/**
 * GET /api/risk/summary
 * Get count of flags by severity
 * Requires: auth, admin only
 */
router.get(
  '/summary',
  authenticate,
  requireAuth,
  authorize(UserRole.SCHOOL_ADMIN, UserRole.SUPER_ADMIN),
  requireSchoolAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user || !req.user.schoolId) {
      throw new UnauthorizedError('User not authenticated');
    }

    const summary = await prisma.riskFlag.groupBy({
      by: ['severity'],
      where: {
        student: {
          schoolId: req.user.schoolId,
        },
      },
      _count: true,
    });

    const counts = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
      CRITICAL: 0,
    };

    summary.forEach((item) => {
      counts[item.severity as keyof typeof counts] = item._count;
    });

    const total = await prisma.riskFlag.count({
      where: {
        student: {
          schoolId: req.user.schoolId,
        },
      },
    });

    res.status(200).json({
      success: true,
      data: {
        ...counts,
        total,
      },
    });
  }),
);

export default router;
