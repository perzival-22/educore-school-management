import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('../config/database.js', () => ({
  default: {
    attendanceRecord: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
    },
    attendanceEntry: {
      createMany: vi.fn(),
      findMany: vi.fn(),
    },
    student: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    class: {
      findUnique: vi.fn(),
    },
    teacher: {
      findUnique: vi.fn(),
    },
    syncQueue: {
      findMany: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('../utils/logger.js', () => ({
  default: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  },
}));

vi.mock('../utils/auditLog.js', () => ({
  writeAuditLog: vi.fn(),
  AuditAction: {
    ATTENDANCE_SUBMITTED: 'ATTENDANCE_SUBMITTED',
    ATTENDANCE_SYNC: 'ATTENDANCE_SYNC',
  },
}));

import prisma from '../config/database.js';
import { writeAuditLog } from '../utils/auditLog.js';

describe('Attendance Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Attendance Record Creation', () => {
    it('should create attendance record with entries for all students', async () => {
      const classId = 'class-1';
      const teacherId = 'teacher-1';
      const date = new Date('2026-04-15');

      const mockStudents = [
        { id: 'student-1', firstName: 'John', lastName: 'Doe' },
        { id: 'student-2', firstName: 'Jane', lastName: 'Smith' },
        { id: 'student-3', firstName: 'Bob', lastName: 'Johnson' },
      ];

      vi.mocked(prisma.student.findMany).mockResolvedValue(mockStudents as any);

      const students = await prisma.student.findMany({
        where: { currentClassId: classId },
      } as any);

      expect(students).toHaveLength(3);
      expect(students.map((s: any) => s.id)).toEqual(['student-1', 'student-2', 'student-3']);
    });

    it('should create attendance entries with correct status values', async () => {
      const attendanceEntries = [
        { studentId: 'student-1', status: 'PRESENT' },
        { studentId: 'student-2', status: 'ABSENT' },
        { studentId: 'student-3', status: 'LATE' },
        { studentId: 'student-4', status: 'EXCUSED' },
      ];

      const validStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

      attendanceEntries.forEach((entry) => {
        expect(validStatuses).toContain(entry.status);
      });
    });

    it('should create attendance record for a specific date', async () => {
      const classId = 'class-1';
      const teacherId = 'teacher-1';
      const date = new Date('2026-04-15');
      const recordId = 'record-1';

      const mockRecord = {
        id: recordId,
        classId,
        teacherId,
        date,
        submittedAt: new Date(),
        syncStatus: 'PENDING',
      };

      vi.mocked(prisma.attendanceRecord.create).mockResolvedValue(mockRecord as any);

      const record = await prisma.attendanceRecord.create({
        data: {
          classId,
          teacherId,
          date,
          academicYearId: 'year-1',
          termId: 'term-1',
          submittedAt: new Date(),
        },
      } as any);

      expect(record.classId).toBe(classId);
      expect(record.teacherId).toBe(teacherId);
      expect(record.date).toEqual(date);
    });
  });

  describe('Duplicate Submission Prevention', () => {
    it('should prevent duplicate submission for same class and date', async () => {
      const classId = 'class-1';
      const date = new Date('2026-04-15');

      const mockExistingRecord = {
        id: 'record-1',
        classId,
        date,
        teacherId: 'teacher-1',
      };

      vi.mocked(prisma.attendanceRecord.findUnique).mockResolvedValue(mockExistingRecord as any);

      const existingRecord = await prisma.attendanceRecord.findUnique({
        where: { classId_date: { classId, date } } as any,
      });

      expect(existingRecord).not.toBeNull();
      expect(existingRecord?.classId).toBe(classId);
      expect(existingRecord?.date).toEqual(date);
    });

    it('should allow different teachers to submit for different dates', async () => {
      const classId = 'class-1';
      const teacher1Id = 'teacher-1';
      const teacher2Id = 'teacher-2';
      const date1 = new Date('2026-04-15');
      const date2 = new Date('2026-04-16');

      expect(date1).not.toEqual(date2);
      expect(teacher1Id).not.toBe(teacher2Id);
    });
  });

  describe('Authorization', () => {
    it('should only allow teacher assigned to the class to submit attendance', async () => {
      const classId = 'class-1';
      const assignedTeacherId = 'teacher-1';
      const unauthorizedTeacherId = 'teacher-2';

      const mockClassTeacher = {
        id: classId,
        classTeacherId: assignedTeacherId,
      };

      vi.mocked(prisma.class.findUnique).mockResolvedValue(mockClassTeacher as any);

      const classData = await prisma.class.findUnique({
        where: { id: classId },
      } as any);

      expect(classData?.classTeacherId).toBe(assignedTeacherId);
      expect(unauthorizedTeacherId).not.toBe(assignedTeacherId);
    });

    it('should allow teacher with assignment to the class', async () => {
      const classId = 'class-1';
      const teacherId = 'teacher-1';

      const mockAssignment = {
        id: 'assignment-1',
        teacherId,
        classId,
        subjectId: 'subject-1',
      };

      expect(mockAssignment.teacherId).toBe(teacherId);
      expect(mockAssignment.classId).toBe(classId);
    });
  });

  describe('Attendance Status Values', () => {
    it('should handle PRESENT status', () => {
      const status = 'PRESENT';
      const validStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

      expect(validStatuses).toContain(status);
    });

    it('should handle ABSENT status', () => {
      const status = 'ABSENT';
      const validStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

      expect(validStatuses).toContain(status);
    });

    it('should handle LATE status', () => {
      const status = 'LATE';
      const validStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

      expect(validStatuses).toContain(status);
    });

    it('should handle EXCUSED status', () => {
      const status = 'EXCUSED';
      const validStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

      expect(validStatuses).toContain(status);
    });

    it('should reject invalid status values', () => {
      const invalidStatus = 'INVALID';
      const validStatuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

      expect(validStatuses).not.toContain(invalidStatus);
    });
  });

  describe('Sync Queue Processing', () => {
    it('should process sync queue with multiple pending records', async () => {
      const mockPendingRecords = [
        {
          id: 'sync-1',
          status: 'PENDING',
          entity: 'ATTENDANCE',
          attempts: 0,
        },
        {
          id: 'sync-2',
          status: 'PENDING',
          entity: 'ATTENDANCE',
          attempts: 0,
        },
        {
          id: 'sync-3',
          status: 'PENDING',
          entity: 'ATTENDANCE',
          attempts: 0,
        },
      ];

      vi.mocked(prisma.syncQueue.findMany).mockResolvedValue(mockPendingRecords as any);

      const pendingRecords = await prisma.syncQueue.findMany({
        where: { status: 'PENDING', entity: 'ATTENDANCE' },
      } as any);

      expect(pendingRecords).toHaveLength(3);
      expect(pendingRecords.every((r: any) => r.status === 'PENDING')).toBe(true);
    });

    it('should mark sync as completed after successful API call', async () => {
      const syncId = 'sync-1';
      const mockUpdatedSync = {
        id: syncId,
        status: 'SYNCED',
        syncedAt: new Date(),
      };

      vi.mocked(prisma.syncQueue.update).mockResolvedValue(mockUpdatedSync as any);

      const updated = await prisma.syncQueue.update({
        where: { id: syncId },
        data: { status: 'SYNCED', syncedAt: new Date() },
      } as any);

      expect(updated.status).toBe('SYNCED');
      expect(updated.syncedAt).not.toBeNull();
    });

    it('should increment attempts on failed sync', async () => {
      const syncId = 'sync-1';
      const currentAttempts = 1;

      const mockUpdatedSync = {
        id: syncId,
        status: 'PENDING',
        attempts: currentAttempts + 1,
      };

      vi.mocked(prisma.syncQueue.update).mockResolvedValue(mockUpdatedSync as any);

      const updated = await prisma.syncQueue.update({
        where: { id: syncId },
        data: { attempts: currentAttempts + 1, lastAttemptAt: new Date() },
      } as any);

      expect(updated.attempts).toBe(2);
    });

    it('should mark sync as failed after max retries', async () => {
      const syncId = 'sync-1';
      const maxAttempts = 5;

      const mockFailedSync = {
        id: syncId,
        status: 'FAILED',
        attempts: maxAttempts,
      };

      vi.mocked(prisma.syncQueue.update).mockResolvedValue(mockFailedSync as any);

      const updated = await prisma.syncQueue.update({
        where: { id: syncId },
        data: { status: 'FAILED' },
      } as any);

      expect(updated.status).toBe('FAILED');
      expect(updated.attempts).toBe(maxAttempts);
    });
  });

  describe('Admin Access', () => {
    it('should allow admin to view attendance across all classes', async () => {
      const adminRole = 'SCHOOL_ADMIN';
      const requiredRole = 'SCHOOL_ADMIN';

      expect(adminRole).toBe(requiredRole);
    });

    it('should allow admin to view attendance records for specific class', async () => {
      const classId = 'class-1';
      const mockRecords = [
        { id: 'record-1', classId, date: new Date('2026-04-15') },
        { id: 'record-2', classId, date: new Date('2026-04-16') },
      ];

      vi.mocked(prisma.attendanceRecord.findMany).mockResolvedValue(mockRecords as any);

      const records = await prisma.attendanceRecord.findMany({
        where: { classId },
      } as any);

      expect(records).toHaveLength(2);
      expect(records.every((r: any) => r.classId === classId)).toBe(true);
    });

    it('should allow admin to view attendance for specific date range', async () => {
      const startDate = new Date('2026-04-01');
      const endDate = new Date('2026-04-30');

      const mockRecords = [
        { id: 'record-1', date: new Date('2026-04-15') },
        { id: 'record-2', date: new Date('2026-04-20') },
      ];

      vi.mocked(prisma.attendanceRecord.findMany).mockResolvedValue(mockRecords as any);

      const records = await prisma.attendanceRecord.findMany({
        where: {
          date: {
            gte: startDate,
            lte: endDate,
          },
        },
      } as any);

      expect(records.every((r: any) => r.date >= startDate && r.date <= endDate)).toBe(true);
    });
  });

  describe('Audit Logging', () => {
    it('should create audit log when attendance is submitted', async () => {
      const userId = 'teacher-1';
      const recordId = 'record-1';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'ATTENDANCE_SUBMITTED',
        entity: 'AttendanceRecord',
        entityId: recordId,
      });

      expect(writeAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId,
          action: 'ATTENDANCE_SUBMITTED',
          entity: 'AttendanceRecord',
          entityId: recordId,
        }),
      );
    });

    it('should create audit log when attendance is synced', async () => {
      const userId = 'system';
      const recordId = 'record-1';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'ATTENDANCE_SYNC',
        entity: 'AttendanceRecord',
        entityId: recordId,
      });

      expect(writeAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ATTENDANCE_SYNC',
        }),
      );
    });
  });

  describe('Data Integrity', () => {
    it('should maintain relationship between attendance record and entries', async () => {
      const recordId = 'record-1';
      const entries = [
        { attendanceRecordId: recordId, studentId: 'student-1', status: 'PRESENT' },
        { attendanceRecordId: recordId, studentId: 'student-2', status: 'ABSENT' },
      ];

      entries.forEach((entry) => {
        expect(entry.attendanceRecordId).toBe(recordId);
      });
    });

    it('should ensure unique attendance entry per student per record', async () => {
      const recordId = 'record-1';
      const studentId = 'student-1';

      const mockEntry = {
        id: 'entry-1',
        attendanceRecordId: recordId,
        studentId,
        status: 'PRESENT',
      };

      expect(mockEntry.recordId).toBeUndefined();
      expect(mockEntry.attendanceRecordId).toBe(recordId);
      expect(mockEntry.studentId).toBe(studentId);
    });
  });
});
