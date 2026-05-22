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
import { UserRole } from '../types/express.js';

const router = Router();

// Zod Schemas
const attendanceEntrySchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
  status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']),
  notes: z.string().optional().nullable(),
});

const submitAttendanceSchema = z.object({
  classId: z.string().min(1, 'Class ID is required'),
  date: z.string().datetime('Invalid date format'),
  entries: z.array(attendanceEntrySchema).min(1, 'At least one attendance entry is required'),
  override: z.boolean().optional().default(false),
});

const attendanceFilterSchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

const attendanceRecordIdParamSchema = z.object({
  recordId: z.string().min(1, 'Record ID is required'),
});

const classIdParamSchema = z.object({
  classId: z.string().min(1, 'Class ID is required'),
});

const studentIdParamSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
});

const updateAttendanceSchema = z.object({
  entries: z.array(attendanceEntrySchema).optional(),
});

const syncAttendanceSchema = z.object({
  submissions: z.array(submitAttendanceSchema).min(1, 'At least one submission is required'),
});

type SubmitAttendanceRequest = z.infer<typeof submitAttendanceSchema>;
type AttendanceFilterQuery = z.infer<typeof attendanceFilterSchema>;
type UpdateAttendanceRequest = z.infer<typeof updateAttendanceSchema>;
type SyncAttendanceRequest = z.infer<typeof syncAttendanceSchema>;

/**
 * POST /attendance/submit
 * Submit attendance for a class on a specific date
 * Teachers can submit for their assigned classes
 */
router.post(
  '/submit',
  authenticate,
  authorize('TEACHER', 'SCHOOL_ADMIN', 'HEAD_OF_DEPARTMENT'),
  requireAuth,
  validate({ body: submitAttendanceSchema }),
  asyncHandler(async (req: Request<{}, {}, SubmitAttendanceRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { classId, date, entries, override } = req.body;
    const submittedDate = new Date(date);

    // Get class with current academic year
    const classData = await prisma.class.findUnique({
      where: { id: classId },
      include: { academicYear: true },
    });

    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    // Get current term
    const term = await prisma.term.findFirst({
      where: {
        academicYearId: classData.academicYearId,
        isCurrent: true,
      },
    });

    if (!term) {
      throw new ValidationError('No current term found');
    }

    // Check teacher authorization (must be assigned to class or be admin)
    if (req.user.role === UserRole.TEACHER) {
      const assignment = await prisma.teacherAssignment.findFirst({
        where: {
          classId,
          teacherId: (
            await prisma.teacher.findFirst({
              where: { userId: req.user.id },
            })
          )?.id,
        },
      });

      if (!assignment) {
        throw new ForbiddenError('You are not assigned to this class');
      }
    }

    // Check for existing attendance record
    const existingRecord = await prisma.attendanceRecord.findUnique({
      where: {
        classId_date: {
          classId,
          date: submittedDate,
        },
      },
    });

    if (existingRecord && !override) {
      throw new ConflictError(
        'Attendance already submitted for this class on this date. Use override flag to update.',
      );
    }

    // Get teacher profile
    const teacher = await prisma.teacher.findFirst({
      where: { userId: req.user.id },
    });

    if (!teacher) {
      throw new ValidationError('Teacher profile not found');
    }

    // Use transaction to create/update record and entries
    const result = await prisma.$transaction(async (tx) => {
      let record = existingRecord;

      if (!record) {
        // Create new attendance record
        record = await tx.attendanceRecord.create({
          data: {
            classId,
            date: submittedDate,
            teacherId: teacher.id,
            termId: term.id,
            academicYearId: classData.academicYearId,
          },
        });
      } else {
        // Delete existing entries if updating
        await tx.attendanceEntry.deleteMany({
          where: { attendanceRecordId: record.id },
        });
      }

      if (!record) {
        throw new ValidationError('Attendance record could not be created');
      }

      // Create attendance entries
      const entriesData = entries.map((entry) => ({
        attendanceRecordId: record.id,
        studentId: entry.studentId,
        status: entry.status as any,
        notes: entry.notes || null,
      }));

      await tx.attendanceEntry.createMany({
        data: entriesData,
      });

      return record;
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'AttendanceRecord',
      entityId: result.id,
      details: {
        classId,
        date: submittedDate,
        entriesCount: entries.length,
        override: override,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Attendance submitted successfully',
      data: {
        recordId: result.id,
        classId,
        date: submittedDate,
        entriesCount: entries.length,
        submittedAt: result.submittedAt,
      },
    });
  }),
);

/**
 * GET /attendance/class/:classId
 * Get attendance records for a class with optional date range filter
 */
router.get(
  '/class/:classId',
  authenticate,
  requireAuth,
  validate({ params: classIdParamSchema, query: attendanceFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { classId } = req.params as unknown as { classId: string };
    const page = ((req.query as unknown as AttendanceFilterQuery).page || 1) as number;
    const limit = ((req.query as unknown as AttendanceFilterQuery).limit || 10) as number;
    const startDate = (req.query as unknown as AttendanceFilterQuery).startDate;
    const endDate = (req.query as unknown as AttendanceFilterQuery).endDate;

    const skip = (page - 1) * limit;

    // Check class exists
    const classData = await prisma.class.findUnique({ where: { id: classId } });
    if (!classData) {
      throw new NotFoundError('Class not found');
    }

    // Build filter
    const where: Record<string, unknown> = { classId };
    if (startDate) {
      where.date = { gte: new Date(startDate) };
    }
    if (endDate) {
      if (where.date) {
        (where.date as any).lte = new Date(endDate);
      } else {
        where.date = { lte: new Date(endDate) };
      }
    }

    // Get total count
    const total = await prisma.attendanceRecord.count({ where });

    // Get paginated records
    const records = await prisma.attendanceRecord.findMany({
      where,
      include: {
        entries: {
          include: {
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                admissionNumber: true,
              },
            },
          },
        },
        teacher: {
          select: {
            id: true,
            user: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
      orderBy: { date: 'desc' },
      skip,
      take: limit,
    });

    res.status(200).json({
      success: true,
      data: records,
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
 * GET /attendance/student/:studentId
 * Get a student's attendance history
 */
router.get(
  '/student/:studentId',
  authenticate,
  requireAuth,
  validate({ params: studentIdParamSchema, query: attendanceFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId } = req.params as unknown as { studentId: string };
    const page = ((req.query as unknown as AttendanceFilterQuery).page || 1) as number;
    const limit = ((req.query as unknown as AttendanceFilterQuery).limit || 10) as number;
    const startDate = (req.query as unknown as AttendanceFilterQuery).startDate;
    const endDate = (req.query as unknown as AttendanceFilterQuery).endDate;

    const skip = (page - 1) * limit;

    // Check student exists
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, firstName: true, lastName: true, admissionNumber: true },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    // Build filter
    const where: Record<string, unknown> = {
      entries: {
        some: { studentId },
      },
    };
    if (startDate) {
      where.date = { gte: new Date(startDate) };
    }
    if (endDate) {
      if (where.date) {
        (where.date as any).lte = new Date(endDate);
      } else {
        where.date = { lte: new Date(endDate) };
      }
    }

    // Get total count
    const total = await prisma.attendanceRecord.count({ where });

    // Get paginated records with student entries
    const records = await prisma.attendanceRecord.findMany({
      where,
      include: {
        entries: {
          where: { studentId },
        },
        class: {
          select: {
            id: true,
            name: true,
            level: true,
          },
        },
      },
      orderBy: { date: 'desc' },
      skip,
      take: limit,
    });

    // Calculate summary statistics
    const allEntries = await prisma.attendanceEntry.findMany({
      where: { studentId },
    });

    const stats = {
      totalPresent: allEntries.filter((e) => e.status === 'PRESENT').length,
      totalAbsent: allEntries.filter((e) => e.status === 'ABSENT').length,
      totalLate: allEntries.filter((e) => e.status === 'LATE').length,
      totalExcused: allEntries.filter((e) => e.status === 'EXCUSED').length,
      attendanceRate: allEntries.length > 0
        ? ((allEntries.filter((e) => e.status === 'PRESENT').length / allEntries.length) * 100).toFixed(2)
        : 0,
    };

    res.status(200).json({
      success: true,
      data: {
        student,
        records,
        stats,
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
 * GET /attendance/today
 * Get today's attendance completion status across all classes
 * Admin view only
 */
router.get(
  '/today',
  authenticate,
  authorize('SUPER_ADMIN', 'SCHOOL_ADMIN', 'HEAD_OF_DEPARTMENT'),
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }
    if (!req.user.schoolId) {
      throw new ForbiddenError('You must belong to a school to access this resource');
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Get all classes for current academic year
    const currentYear = await prisma.academicYear.findFirst({
      where: { isCurrent: true, schoolId: req.user.schoolId },
    });

    if (!currentYear) {
      throw new ValidationError('No current academic year found');
    }

    const classes = await prisma.class.findMany({
      where: {
        academicYearId: currentYear.id,
      },
      select: {
        id: true,
        name: true,
        level: true,
      },
    });

    // Get attendance records for today
    const todayRecords = await prisma.attendanceRecord.findMany({
      where: {
        date: {
          gte: today,
          lt: tomorrow,
        },
        class: {
          academicYearId: currentYear.id,
        },
      },
      select: {
        classId: true,
      },
    });

    const submittedClassIds = new Set(todayRecords.map((r) => r.classId));

    const classStatuses = classes.map((cls) => ({
      classId: cls.id,
      className: cls.name,
      level: cls.level,
      isSubmitted: submittedClassIds.has(cls.id),
    }));

    const submitted = classStatuses.filter((c) => c.isSubmitted).length;
    const pending = classStatuses.filter((c) => !c.isSubmitted).length;

    res.status(200).json({
      success: true,
      data: {
        date: today.toISOString().split('T')[0],
        summary: {
          totalClasses: classStatuses.length,
          submitted,
          pending,
          completionRate: classStatuses.length > 0
            ? ((submitted / classStatuses.length) * 100).toFixed(2)
            : 0,
        },
        classes: classStatuses,
      },
    });
  }),
);

/**
 * PUT /attendance/:recordId
 * Update an attendance record (admin or original teacher)
 */
router.put(
  '/:recordId',
  authenticate,
  requireAuth,
  validate({ params: attendanceRecordIdParamSchema, body: updateAttendanceSchema }),
  asyncHandler(async (req: Request<{ recordId: string }, {}, UpdateAttendanceRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { recordId } = req.params;
    const { entries } = req.body;

    // Get record
    const record = await prisma.attendanceRecord.findUnique({
      where: { id: recordId },
      include: { teacher: { select: { userId: true } } },
    });

    if (!record) {
      throw new NotFoundError('Attendance record not found');
    }

    // Check authorization
    if (req.user.role !== UserRole.SCHOOL_ADMIN && req.user.id !== record.teacher.userId) {
      throw new ForbiddenError('You do not have permission to update this record');
    }

    // Update entries if provided
    let result = record;
    if (entries && entries.length > 0) {
      result = await prisma.$transaction(async (tx) => {
        // Delete existing entries
        await tx.attendanceEntry.deleteMany({
          where: { attendanceRecordId: recordId },
        });

        // Create new entries
        const entriesData = entries.map((entry) => ({
          attendanceRecordId: recordId,
          studentId: entry.studentId,
          status: entry.status as any,
          notes: entry.notes || null,
        }));

        await tx.attendanceEntry.createMany({
          data: entriesData,
        });

        // Update attendance record's updatedAt
        return tx.attendanceRecord.update({
          where: { id: recordId },
          data: { updatedAt: new Date() },
          include: { teacher: { select: { userId: true } } },
        });
      });
    }

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.UPDATE,
      entity: 'AttendanceRecord',
      entityId: recordId,
      details: {
        updatedEntriesCount: entries?.length,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Attendance record updated successfully',
      data: result,
    });
  }),
);

/**
 * POST /attendance/sync
 * Sync offline attendance submissions
 * Accepts array of pending submissions and processes each one
 */
router.post(
  '/sync',
  authenticate,
  authorize('TEACHER', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ body: syncAttendanceSchema }),
  asyncHandler(async (req: Request<{}, {}, SyncAttendanceRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { submissions } = req.body;
    const results: any[] = [];

    for (const submission of submissions) {
      try {
        const { classId, date, entries } = submission;
        const submittedDate = new Date(date);

        // Get class with academic year
        const classData = await prisma.class.findUnique({
          where: { id: classId },
          include: { academicYear: true },
        });

        if (!classData) {
          results.push({
            classId,
            date,
            success: false,
            error: 'Class not found',
          });
          continue;
        }

        // Get current term
        const term = await prisma.term.findFirst({
          where: {
            academicYearId: classData.academicYearId,
            isCurrent: true,
          },
        });

        if (!term) {
          results.push({
            classId,
            date,
            success: false,
            error: 'No current term found',
          });
          continue;
        }

        // Get teacher
        const teacher = await prisma.teacher.findFirst({
          where: { userId: req.user.id },
        });

        if (!teacher) {
          results.push({
            classId,
            date,
            success: false,
            error: 'Teacher profile not found',
          });
          continue;
        }

        // Check for existing record
        let existingRecord = await prisma.attendanceRecord.findUnique({
          where: {
            classId_date: {
              classId,
              date: submittedDate,
            },
          },
        });

        // Create or update record and entries in transaction
        const record = await prisma.$transaction(async (tx) => {
          let rec = existingRecord;

          if (!rec) {
            rec = await tx.attendanceRecord.create({
              data: {
                classId,
                date: submittedDate,
                teacherId: teacher.id,
                termId: term.id,
                academicYearId: classData.academicYearId,
                syncStatus: 'SYNCED',
              },
            });
          } else {
            // Delete existing entries
            await tx.attendanceEntry.deleteMany({
              where: { attendanceRecordId: rec.id },
            });

            // Mark as synced
            rec = await tx.attendanceRecord.update({
              where: { id: rec.id },
              data: { syncStatus: 'SYNCED', updatedAt: new Date() },
            });
          }

          if (!rec) {
            throw new ValidationError('Attendance record could not be synced');
          }

          // Create entries
          const entriesData = entries.map((entry) => ({
            attendanceRecordId: rec.id,
            studentId: entry.studentId,
            status: entry.status as any,
            notes: entry.notes || null,
          }));

          await tx.attendanceEntry.createMany({
            data: entriesData,
          });

          return rec;
        });

        results.push({
          classId,
          date,
          success: true,
          recordId: record.id,
          entriesCount: entries.length,
        });
      } catch (error) {
        logger.error('Error syncing attendance submission', error);
        results.push({
          classId: submission.classId,
          date: submission.date,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'AttendanceSync',
      entityId: 'sync-batch',
      details: {
        submissionsCount: submissions.length,
        successCount: results.filter((r) => r.success).length,
        failureCount: results.filter((r) => !r.success).length,
      },
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Attendance sync completed',
      data: {
        totalSubmissions: submissions.length,
        successCount: results.filter((r) => r.success).length,
        failureCount: results.filter((r) => !r.success).length,
        results,
      },
    });
  }),
);

/**
 * GET /attendance/summary
 * Get attendance summary statistics by class and date range
 */
router.get(
  '/summary',
  authenticate,
  requireAuth,
  validate({ query: attendanceFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const startDate = (req.query as unknown as AttendanceFilterQuery).startDate;
    const endDate = (req.query as unknown as AttendanceFilterQuery).endDate;

    // Build filter
    const where: Record<string, unknown> = {};
    if (startDate) {
      where.date = { gte: new Date(startDate) };
    }
    if (endDate) {
      if (where.date) {
        (where.date as any).lte = new Date(endDate);
      } else {
        where.date = { lte: new Date(endDate) };
      }
    }

    // Get records with entries
    const records = await prisma.attendanceRecord.findMany({
      where,
      include: {
        entries: true,
        class: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Group by class and calculate stats
    const classSummaries: Record<string, any> = {};

    for (const record of records) {
      if (!classSummaries[record.classId]) {
        classSummaries[record.classId] = {
          classId: record.classId,
          className: record.class.name,
          totalEntries: 0,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
        };
      }

      for (const entry of record.entries) {
        classSummaries[record.classId].totalEntries += 1;
        if (entry.status === 'PRESENT') classSummaries[record.classId].present += 1;
        if (entry.status === 'ABSENT') classSummaries[record.classId].absent += 1;
        if (entry.status === 'LATE') classSummaries[record.classId].late += 1;
        if (entry.status === 'EXCUSED') classSummaries[record.classId].excused += 1;
      }
    }

    // Calculate percentages
    const summaries = Object.values(classSummaries).map((summary: any) => ({
      ...summary,
      presentPercentage: summary.totalEntries > 0
        ? ((summary.present / summary.totalEntries) * 100).toFixed(2)
        : 0,
      absentPercentage: summary.totalEntries > 0
        ? ((summary.absent / summary.totalEntries) * 100).toFixed(2)
        : 0,
      latePercentage: summary.totalEntries > 0
        ? ((summary.late / summary.totalEntries) * 100).toFixed(2)
        : 0,
      excusedPercentage: summary.totalEntries > 0
        ? ((summary.excused / summary.totalEntries) * 100).toFixed(2)
        : 0,
    }));

    res.status(200).json({
      success: true,
      data: {
        dateRange: {
          startDate: startDate || 'not specified',
          endDate: endDate || 'not specified',
        },
        summaries,
        totalRecords: records.length,
        totalClasses: Object.keys(classSummaries).length,
      },
    });
  }),
);

export default router;
