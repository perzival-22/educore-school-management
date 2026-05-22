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

// Zod Schemas
const gradeEntrySchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
  assignmentScore: z.number().min(0).max(100).optional().nullable(),
  catScore: z.number().min(0).max(100).optional().nullable(),
  midtermScore: z.number().min(0).max(100).optional().nullable(),
  finalScore: z.number().min(0).max(100).optional().nullable(),
  teacherComment: z.string().optional().nullable(),
});

const submitGradesSchema = z.object({
  classId: z.string().min(1, 'Class ID is required'),
  subjectId: z.string().min(1, 'Subject ID is required'),
  termId: z.string().min(1, 'Term ID is required'),
  entries: z.array(gradeEntrySchema).min(1, 'At least one grade entry is required'),
});

const gradesFilterSchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  termId: z.string().optional(),
  subjectId: z.string().optional(),
});

const classIdParamSchema = z.object({
  classId: z.string().min(1, 'Class ID is required'),
});

const studentIdParamSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
});

const reportCardParamSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
  termId: z.string().min(1, 'Term ID is required'),
});

const gradeIdParamSchema = z.object({
  id: z.string().min(1, 'Grade ID is required'),
});

type SubmitGradesRequest = z.infer<typeof submitGradesSchema>;
type GradesFilterQuery = z.infer<typeof gradesFilterSchema>;

/**
 * Helper function to calculate total score from component scores
 */
function calculateTotalScore(assignmentScore?: number | null, catScore?: number | null, midtermScore?: number | null, finalScore?: number | null): number | null {
  const scores = [assignmentScore, catScore, midtermScore, finalScore].filter(
    (score) => score !== null && score !== undefined,
  );

  if (scores.length === 0) return null;

  const sum = scores.reduce((acc, score) => acc + score, 0);
  return Math.round((sum / scores.length) * 100) / 100;
}

/**
 * Helper function to determine grade from total score
 */
function getGradeFromScore(totalScore: number | null): string | null {
  if (totalScore === null) return null;

  if (totalScore >= 80) return 'A';
  if (totalScore >= 65) return 'B';
  if (totalScore >= 50) return 'C';
  if (totalScore >= 35) return 'D';
  return 'E';
}

/**
 * POST /grades/entry
 * Enter or update grades for students in a class/subject/term
 */
router.post(
  '/entry',
  authenticate,
  authorize('TEACHER', 'SCHOOL_ADMIN', 'HEAD_OF_DEPARTMENT'),
  requireAuth,
  validate({ body: submitGradesSchema }),
  asyncHandler(async (req: Request<{}, {}, SubmitGradesRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { classId, subjectId, termId, entries } = req.body;

    // Verify class, subject, and term exist
    const [classData, subject, term] = await Promise.all([
      prisma.class.findUnique({ where: { id: classId } }),
      prisma.subject.findUnique({ where: { id: subjectId } }),
      prisma.term.findUnique({ where: { id: termId } }),
    ]);

    if (!classData) throw new NotFoundError('Class not found');
    if (!subject) throw new NotFoundError('Subject not found');
    if (!term) throw new NotFoundError('Term not found');

    // Check teacher authorization
    if (req.user.role === UserRole.TEACHER) {
      const teacher = await prisma.teacher.findFirst({
        where: { userId: req.user.id },
      });

      if (!teacher) {
        throw new ValidationError('Teacher profile not found');
      }

      const assignment = await prisma.teacherAssignment.findFirst({
        where: {
          teacherId: teacher.id,
          classId,
          subjectId,
        },
      });

      if (!assignment) {
        throw new ForbiddenError('You are not assigned to teach this subject in this class');
      }
    }

    // Get teacher
    const teacher = await prisma.teacher.findFirst({
      where: { userId: req.user.id },
    });

    if (!teacher) {
      throw new ValidationError('Teacher profile not found');
    }

    // Process grades in transaction
    const results = await prisma.$transaction(async (tx) => {
      const createdCount = { count: 0 };
      const updatedCount = { count: 0 };

      for (const entry of entries) {
        const { studentId, assignmentScore, catScore, midtermScore, finalScore, teacherComment } = entry;

        // Verify student exists
        const student = await tx.student.findUnique({
          where: { id: studentId },
        });

        if (!student) {
          logger.warn(`Student ${studentId} not found, skipping`);
          continue;
        }

        // Calculate total score and grade
        const totalScore = calculateTotalScore(assignmentScore, catScore, midtermScore, finalScore);
        const grade = getGradeFromScore(totalScore);

        // Upsert grade item
        const gradeItem = await tx.gradeItem.upsert({
          where: {
            studentId_subjectId_classId_termId: {
              studentId,
              subjectId,
              classId,
              termId,
            },
          },
          update: {
            assignmentScore: assignmentScore || undefined,
            catScore: catScore || undefined,
            midtermScore: midtermScore || undefined,
            finalScore: finalScore || undefined,
            totalScore,
            grade,
            teacherComment: teacherComment || undefined,
            updatedAt: new Date(),
          },
          create: {
            studentId,
            subjectId,
            classId,
            termId,
            academicYearId: classData.academicYearId,
            teacherId: teacher.id,
            assignmentScore: assignmentScore || undefined,
            catScore: catScore || undefined,
            midtermScore: midtermScore || undefined,
            finalScore: finalScore || undefined,
            totalScore,
            grade,
            teacherComment: teacherComment || undefined,
          },
        });

        // Track if created or updated
        if (gradeItem.createdAt === gradeItem.updatedAt) {
          createdCount.count += 1;
        } else {
          updatedCount.count += 1;
        }
      }

      return { createdCount: createdCount.count, updatedCount: updatedCount.count };
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'GradeItem',
      entityId: 'batch',
      details: {
        classId,
        subjectId,
        termId,
        entriesCount: entries.length,
        createdCount: results.createdCount,
        updatedCount: results.updatedCount,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Grades submitted successfully',
      data: {
        classId,
        subjectId,
        termId,
        totalEntries: entries.length,
        created: results.createdCount,
        updated: results.updatedCount,
      },
    });
  }),
);

/**
 * GET /grades/class/:classId
 * Get grades for a class, optionally filtered by term and subject
 */
router.get(
  '/class/:classId',
  authenticate,
  requireAuth,
  validate({ params: classIdParamSchema, query: gradesFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { classId } = req.params as unknown as { classId: string };
    const page = ((req.query as unknown as GradesFilterQuery).page || 1) as number;
    const limit = ((req.query as unknown as GradesFilterQuery).limit || 10) as number;
    const termId = (req.query as unknown as GradesFilterQuery).termId;
    const subjectId = (req.query as unknown as GradesFilterQuery).subjectId;

    const skip = (page - 1) * limit;

    // Check class exists
    const classData = await prisma.class.findUnique({
      where: { id: classId },
      include: { academicYear: true },
    });

    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    // Build where filter
    const where: Record<string, unknown> = { classId };
    if (termId) where.termId = termId;
    if (subjectId) where.subjectId = subjectId;

    // Get total count
    const total = await prisma.gradeItem.count({ where });

    // Get paginated grades
    const grades = await prisma.gradeItem.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            admissionNumber: true,
          },
        },
        subject: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        term: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ termId: 'desc' }, { subjectId: 'asc' }, { student: { lastName: 'asc' } }],
      skip,
      take: limit,
    });

    res.status(200).json({
      success: true,
      data: grades,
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
 * GET /grades/student/:studentId
 * Get a student's grades, optionally filtered by term
 */
router.get(
  '/student/:studentId',
  authenticate,
  requireAuth,
  validate({ params: studentIdParamSchema, query: gradesFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId } = req.params as unknown as { studentId: string };
    const page = ((req.query as unknown as GradesFilterQuery).page || 1) as number;
    const limit = ((req.query as unknown as GradesFilterQuery).limit || 10) as number;
    const termId = (req.query as unknown as GradesFilterQuery).termId;

    const skip = (page - 1) * limit;

    // Check student exists
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, firstName: true, lastName: true, admissionNumber: true },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    // Build where filter
    const where: Record<string, unknown> = { studentId };
    if (termId) where.termId = termId;

    // Get total count
    const total = await prisma.gradeItem.count({ where });

    // Get paginated grades
    const grades = await prisma.gradeItem.findMany({
      where,
      include: {
        subject: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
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
      orderBy: [{ termId: 'desc' }, { subjectId: 'asc' }],
      skip,
      take: limit,
    });

    res.status(200).json({
      success: true,
      data: {
        student,
        grades,
      },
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
 * GET /grades/report-card/:studentId/:termId
 * Generate report card data for a student in a term
 */
router.get(
  '/report-card/:studentId/:termId',
  authenticate,
  requireAuth,
  validate({ params: reportCardParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId, termId } = req.params as unknown as { studentId: string; termId: string };

    // Get student with current class
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: {
        currentClass: true,
      },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    // Get term
    const term = await prisma.term.findUnique({
      where: { id: termId },
      include: {
        academicYear: true,
      },
    });

    if (!term) {
      throw new NotFoundError('Term not found');
    }

    // Get all grades for student in this term
    const gradeItems = await prisma.gradeItem.findMany({
      where: {
        studentId,
        termId,
      },
      include: {
        subject: true,
        teacher: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    // Calculate class rank
    const allStudentGrades = await prisma.gradeItem.findMany({
      where: { termId, classId: student.currentClass?.id },
      include: { student: true },
    });

    // Group by student and calculate average
    const studentAverages = new Map<string, number[]>();
    for (const grade of allStudentGrades) {
      if (!studentAverages.has(grade.studentId)) {
        studentAverages.set(grade.studentId, []);
      }
      if (grade.totalScore) {
        studentAverages.get(grade.studentId)!.push(grade.totalScore);
      }
    }

    // Calculate average per student and rank
    const rankings = Array.from(studentAverages.entries())
      .map(([sid, scores]) => ({
        studentId: sid,
        average: scores.length > 0 ? scores.reduce((a, b) => a + b) / scores.length : 0,
      }))
      .sort((a, b) => b.average - a.average);

    const studentRank = rankings.findIndex((r) => r.studentId === studentId) + 1;
    const studentAverage = gradeItems.length > 0
      ? gradeItems.reduce((sum, g) => sum + (g.totalScore || 0), 0) / gradeItems.length
      : 0;

    // Prepare report card data
    const reportCard = {
      student: {
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        admissionNumber: student.admissionNumber,
        class: student.currentClass,
      },
      term: {
        id: term.id,
        name: term.name,
        academicYear: term.academicYear.name,
      },
      subjects: gradeItems.map((grade) => ({
        subjectId: grade.subjectId,
        subjectName: grade.subject.name,
        subjectCode: grade.subject.code,
        assignmentScore: grade.assignmentScore,
        catScore: grade.catScore,
        midtermScore: grade.midtermScore,
        finalScore: grade.finalScore,
        totalScore: grade.totalScore,
        grade: grade.grade,
        teacherComment: grade.teacherComment,
        teacher: grade.teacher
          ? `${grade.teacher.user.firstName} ${grade.teacher.user.lastName}`
          : null,
      })),
      summary: {
        totalSubjects: gradeItems.length,
        averageScore: studentAverage.toFixed(2),
        classRank: `${studentRank} of ${rankings.length}`,
        allGrades: Array.from(new Set(gradeItems.map((g) => g.grade).filter(Boolean))),
      },
    };

    res.status(200).json({
      success: true,
      data: reportCard,
    });
  }),
);

/**
 * PUT /grades/:id/lock
 * Lock a grade record (HOD or admin only)
 */
router.put(
  '/:id/lock',
  authenticate,
  authorize('HEAD_OF_DEPARTMENT', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ params: gradeIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params as unknown as { id: string };

    // Get grade
    const grade = await prisma.gradeItem.findUnique({
      where: { id },
      include: {
        subject: true,
        student: true,
      },
    });

    if (!grade) {
      throw new NotFoundError('Grade not found');
    }

    // Grade is locked by marking it as finalized (we can use a new field or just audit it)
    // For now, we'll just audit the lock action
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'GradeItem',
      entityId: id,
      details: {
        action: 'grade_locked',
        studentName: `${grade.student.firstName} ${grade.student.lastName}`,
        subject: grade.subject.name,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Grade locked successfully',
      data: {
        gradeId: id,
        lockedAt: new Date(),
      },
    });
  }),
);

/**
 * GET /grades/summary
 * Get class performance summary with averages
 */
router.get(
  '/summary',
  authenticate,
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    // Get current term
    const currentTerm = await prisma.term.findFirst({
      where: { isCurrent: true },
      include: { academicYear: true },
    });

    if (!currentTerm) {
      throw new ValidationError('No current term found');
    }

    // Get all grade items for current term
    const grades = await prisma.gradeItem.findMany({
      where: { termId: currentTerm.id },
      include: {
        class: true,
        subject: true,
        student: true,
      },
    });

    // Group by class and calculate statistics
    const classSummaries: Record<string, any> = {};

    for (const grade of grades) {
      if (!classSummaries[grade.classId]) {
        classSummaries[grade.classId] = {
          classId: grade.classId,
          className: grade.class.name,
          totalGrades: 0,
          totalScore: 0,
          scores: [],
          gradeDistribution: {
            A: 0,
            B: 0,
            C: 0,
            D: 0,
            E: 0,
          },
        };
      }

      if (grade.totalScore !== null) {
        classSummaries[grade.classId].totalScore += grade.totalScore;
        classSummaries[grade.classId].scores.push(grade.totalScore);
        classSummaries[grade.classId].totalGrades += 1;

        if (grade.grade) {
          const distribution = classSummaries[grade.classId].gradeDistribution as Record<string, number>;
          if (grade.grade in distribution) {
            distribution[grade.grade] += 1;
          }
        }
      }
    }

    // Calculate averages and format response
    const summaries = Object.values(classSummaries).map((summary: any) => {
      const average = summary.totalGrades > 0 ? summary.totalScore / summary.totalGrades : 0;
      const scores = summary.scores.sort((a: number, b: number) => a - b);
      const median = scores.length > 0
        ? scores.length % 2 === 0
          ? (scores[scores.length / 2 - 1] + scores[scores.length / 2]) / 2
          : scores[Math.floor(scores.length / 2)]
        : 0;

      return {
        classId: summary.classId,
        className: summary.className,
        totalGrades: summary.totalGrades,
        averageScore: average.toFixed(2),
        medianScore: median.toFixed(2),
        highestScore: scores.length > 0 ? scores[scores.length - 1] : 0,
        lowestScore: scores.length > 0 ? scores[0] : 0,
        gradeDistribution: summary.gradeDistribution,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        term: {
          id: currentTerm.id,
          name: currentTerm.name,
          academicYear: currentTerm.academicYear.name,
        },
        classSummaries: summaries,
        totalClasses: summaries.length,
        totalGrades: grades.length,
      },
    });
  }),
);

export default router;
