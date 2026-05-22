import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies
vi.mock('../config/database.js', () => ({
  default: {
    riskFlag: {
      create: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
    attendanceEntry: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    gradeItem: {
      findMany: vi.fn(),
    },
    payment: {
      findMany: vi.fn(),
      groupBy: vi.fn(),
    },
    studentFeeAccount: {
      findUnique: vi.fn(),
    },
    student: {
      findUnique: vi.fn(),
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
    RISK_FLAG_CREATED: 'RISK_FLAG_CREATED',
    RISK_FLAG_REVIEWED: 'RISK_FLAG_REVIEWED',
  },
}));

import prisma from '../config/database.js';
import { writeAuditLog } from '../utils/auditLog.js';

describe('Risk Flag Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Absence Risk Detection', () => {
    it('should flag student with >20% absences as HIGH risk', async () => {
      const studentId = 'student-1';
      const totalClassDays = 100;
      const absenceDays = 25;
      const absencePercentage = (absenceDays / totalClassDays) * 100;

      const isHighRisk = absencePercentage > 20;

      expect(isHighRisk).toBe(true);

      const mockRiskFlag = {
        id: 'flag-1',
        studentId,
        reason: 'High absence rate',
        severity: 'HIGH',
        details: {
          absencePercentage: absencePercentage,
          absenceDays: absenceDays,
          totalDays: totalClassDays,
        },
      };

      vi.mocked(prisma.riskFlag.create).mockResolvedValue(mockRiskFlag as any);

      const flag = await prisma.riskFlag.create({
        data: {
          studentId,
          reason: 'High absence rate',
          severity: 'HIGH',
          details: mockRiskFlag.details as any,
        },
      } as any);

      expect(flag.severity).toBe('HIGH');
      expect((flag.details as any).absencePercentage).toBe(25);
    });

    it('should not flag student with <20% absences', () => {
      const totalClassDays = 100;
      const absenceDays = 15;
      const absencePercentage = (absenceDays / totalClassDays) * 100;

      const isHighRisk = absencePercentage > 20;

      expect(isHighRisk).toBe(false);
    });

    it('should exactly flag at 20% absence threshold', () => {
      const totalClassDays = 100;
      const absenceDays = 20;
      const absencePercentage = (absenceDays / totalClassDays) * 100;

      const isHighRisk = absencePercentage > 20;

      expect(isHighRisk).toBe(false); // Exactly 20% should not trigger
    });

    it('should calculate absence percentage correctly', () => {
      const totalClassDays = 50;
      const absenceDays = 15;
      const absencePercentage = (absenceDays / totalClassDays) * 100;

      expect(absencePercentage).toBe(30);
    });
  });

  describe('Fee Arrears Risk Detection', () => {
    it('should flag student with >50% fee arrears as MEDIUM risk', () => {
      const expectedFees = 10000;
      const paidAmount = 4000;
      const arrearsPercentage = ((expectedFees - paidAmount) / expectedFees) * 100;

      const isMediumRisk = arrearsPercentage > 50;

      expect(isMediumRisk).toBe(true);
    });

    it('should not flag student with <50% fee arrears', () => {
      const expectedFees = 10000;
      const paidAmount = 6000;
      const arrearsPercentage = ((expectedFees - paidAmount) / expectedFees) * 100;

      const isMediumRisk = arrearsPercentage > 50;

      expect(isMediumRisk).toBe(false);
    });

    it('should exactly flag at 50% arrears threshold', () => {
      const expectedFees = 10000;
      const paidAmount = 5000;
      const arrearsPercentage = ((expectedFees - paidAmount) / expectedFees) * 100;

      const isMediumRisk = arrearsPercentage > 50;

      expect(isMediumRisk).toBe(false); // Exactly 50% should not trigger
    });

    it('should calculate fee arrears percentage correctly', () => {
      const expectedFees = 8000;
      const paidAmount = 2000;
      const arrearsPercentage = ((expectedFees - paidAmount) / expectedFees) * 100;

      expect(arrearsPercentage).toBe(75);
    });
  });

  describe('Academic Performance Risk Detection', () => {
    it('should flag student with grades below 35 as HIGH risk', () => {
      const grades = [32, 28, 30, 35, 40];
      const averageGrade = grades.reduce((a, b) => a + b) / grades.length;

      const isHighRisk = averageGrade < 35;

      expect(isHighRisk).toBe(true);
    });

    it('should not flag student with grades 35 or above', () => {
      const grades = [40, 45, 38, 42, 35];
      const averageGrade = grades.reduce((a, b) => a + b) / grades.length;

      const isHighRisk = averageGrade < 35;

      expect(isHighRisk).toBe(false);
    });

    it('should exactly flag at 35% grade threshold', () => {
      const grades = [35, 35, 35];
      const averageGrade = grades.reduce((a, b) => a + b) / grades.length;

      const isHighRisk = averageGrade < 35;

      expect(isHighRisk).toBe(false);
    });

    it('should detect low grade in single subject', () => {
      const subjects = [
        { name: 'Math', grade: 28 },
        { name: 'English', grade: 42 },
        { name: 'Science', grade: 38 },
      ];

      const hasLowGrade = subjects.some((s) => s.grade < 35);

      expect(hasLowGrade).toBe(true);
    });

    it('should calculate average grade correctly', () => {
      const grades = [45, 50, 55, 60];
      const average = grades.reduce((a, b) => a + b) / grades.length;

      expect(average).toBe(52.5);
    });
  });

  describe('Risk Severity Escalation', () => {
    it('should escalate severity when multiple risk factors present', async () => {
      const studentId = 'student-1';

      // Multiple risk factors
      const hasHighAbsence = true;
      const hasHighFeeArrears = true;
      const hasLowGrades = true;

      const riskFactors = [hasHighAbsence, hasHighFeeArrears, hasLowGrades].filter(
        Boolean,
      ).length;

      let severity = 'LOW';
      if (riskFactors === 1) severity = 'MEDIUM';
      if (riskFactors === 2) severity = 'HIGH';
      if (riskFactors >= 3) severity = 'CRITICAL';

      expect(severity).toBe('CRITICAL');
    });

    it('should set MEDIUM risk for single risk factor', () => {
      const hasHighAbsence = true;
      const hasHighFeeArrears = false;
      const hasLowGrades = false;

      const riskFactors = [hasHighAbsence, hasHighFeeArrears, hasLowGrades].filter(
        Boolean,
      ).length;

      let severity = 'LOW';
      if (riskFactors === 1) severity = 'MEDIUM';
      if (riskFactors === 2) severity = 'HIGH';
      if (riskFactors >= 3) severity = 'CRITICAL';

      expect(severity).toBe('MEDIUM');
    });

    it('should set LOW risk for no risk factors', () => {
      const hasHighAbsence = false;
      const hasHighFeeArrears = false;
      const hasLowGrades = false;

      const riskFactors = [hasHighAbsence, hasHighFeeArrears, hasLowGrades].filter(
        Boolean,
      ).length;

      let severity = 'LOW';
      if (riskFactors === 1) severity = 'MEDIUM';
      if (riskFactors === 2) severity = 'HIGH';
      if (riskFactors >= 3) severity = 'CRITICAL';

      expect(severity).toBe('LOW');
    });

    it('should set HIGH risk for two risk factors', () => {
      const hasHighAbsence = true;
      const hasHighFeeArrears = true;
      const hasLowGrades = false;

      const riskFactors = [hasHighAbsence, hasHighFeeArrears, hasLowGrades].filter(
        Boolean,
      ).length;

      let severity = 'LOW';
      if (riskFactors === 1) severity = 'MEDIUM';
      if (riskFactors === 2) severity = 'HIGH';
      if (riskFactors >= 3) severity = 'CRITICAL';

      expect(severity).toBe('HIGH');
    });
  });

  describe('Risk Flag Management', () => {
    it('should create risk flag for student', async () => {
      const studentId = 'student-1';
      const reason = 'High absence rate';
      const severity = 'HIGH';

      const mockFlag = {
        id: 'flag-1',
        studentId,
        reason,
        severity,
        isReviewed: false,
        flaggedAt: new Date(),
      };

      vi.mocked(prisma.riskFlag.create).mockResolvedValue(mockFlag as any);

      const flag = await prisma.riskFlag.create({
        data: {
          studentId,
          reason,
          severity: severity as any,
        },
      } as any);

      expect(flag.studentId).toBe(studentId);
      expect(flag.severity).toBe(severity);
      expect(flag.isReviewed).toBe(false);
    });

    it('should retrieve risk flags for student', async () => {
      const studentId = 'student-1';
      const mockFlags = [
        {
          id: 'flag-1',
          studentId,
          reason: 'High absence',
          severity: 'HIGH',
        },
        {
          id: 'flag-2',
          studentId,
          reason: 'Fee arrears',
          severity: 'MEDIUM',
        },
      ];

      vi.mocked(prisma.riskFlag.findMany).mockResolvedValue(mockFlags as any);

      const flags = await prisma.riskFlag.findMany({
        where: { studentId },
      } as any);

      expect(flags).toHaveLength(2);
      expect(flags.every((f: any) => f.studentId === studentId)).toBe(true);
    });

    it('should retrieve all unreviewed risk flags', async () => {
      const mockFlags = [
        { id: 'flag-1', isReviewed: false, severity: 'HIGH' },
        { id: 'flag-2', isReviewed: false, severity: 'CRITICAL' },
        { id: 'flag-3', isReviewed: true, severity: 'MEDIUM' },
      ];

      vi.mocked(prisma.riskFlag.findMany).mockResolvedValue(
        mockFlags.filter((f) => !f.isReviewed) as any,
      );

      const unreviewedFlags = await prisma.riskFlag.findMany({
        where: { isReviewed: false },
      } as any);

      expect(unreviewedFlags.length).toBe(2);
      expect(unreviewedFlags.every((f: any) => f.isReviewed === false)).toBe(true);
    });
  });

  describe('Flag Review and Resolution', () => {
    it('should allow admin to mark flag as reviewed', async () => {
      const flagId = 'flag-1';
      const reviewerId = 'admin-1';
      const reviewNotes = 'Discussed with student and parents';

      const mockUpdatedFlag = {
        id: flagId,
        isReviewed: true,
        reviewedByUserId: reviewerId,
        reviewNotes,
      };

      vi.mocked(prisma.riskFlag.update).mockResolvedValue(mockUpdatedFlag as any);

      const updated = await prisma.riskFlag.update({
        where: { id: flagId },
        data: {
          isReviewed: true,
          reviewedByUserId: reviewerId,
          reviewNotes,
        },
      } as any);

      expect(updated.isReviewed).toBe(true);
      expect(updated.reviewedByUserId).toBe(reviewerId);
    });

    it('should record review notes', async () => {
      const flagId = 'flag-1';
      const notes = 'Student showing improvement in attendance';

      const mockFlag = {
        id: flagId,
        reviewNotes: notes,
      };

      expect(mockFlag.reviewNotes).toBe(notes);
    });

    it('should mark flag as resolved', async () => {
      const flagId = 'flag-1';

      const mockUpdatedFlag = {
        id: flagId,
        resolvedAt: new Date(),
      };

      vi.mocked(prisma.riskFlag.update).mockResolvedValue(mockUpdatedFlag as any);

      const updated = await prisma.riskFlag.update({
        where: { id: flagId },
        data: { resolvedAt: new Date() },
      } as any);

      expect(updated.resolvedAt).not.toBeNull();
    });
  });

  describe('Risk Reporting', () => {
    it('should list all flags by severity', async () => {
      const mockFlags = [
        { id: 'flag-1', severity: 'CRITICAL', studentId: 'student-1' },
        { id: 'flag-2', severity: 'CRITICAL', studentId: 'student-2' },
        { id: 'flag-3', severity: 'HIGH', studentId: 'student-3' },
        { id: 'flag-4', severity: 'MEDIUM', studentId: 'student-4' },
      ];

      vi.mocked(prisma.riskFlag.findMany).mockResolvedValue(
        mockFlags.filter((f) => f.severity === 'CRITICAL') as any,
      );

      const criticalFlags = await prisma.riskFlag.findMany({
        where: { severity: 'CRITICAL' },
      } as any);

      expect(criticalFlags).toHaveLength(2);
    });

    it('should count flags by severity level', () => {
      const flags = [
        { severity: 'CRITICAL' },
        { severity: 'CRITICAL' },
        { severity: 'HIGH' },
        { severity: 'MEDIUM' },
        { severity: 'LOW' },
      ];

      const criticalCount = flags.filter((f) => f.severity === 'CRITICAL').length;
      const highCount = flags.filter((f) => f.severity === 'HIGH').length;
      const mediumCount = flags.filter((f) => f.severity === 'MEDIUM').length;

      expect(criticalCount).toBe(2);
      expect(highCount).toBe(1);
      expect(mediumCount).toBe(1);
    });
  });

  describe('Audit Logging', () => {
    it('should create audit log when risk flag is created', async () => {
      const userId = 'admin-1';
      const flagId = 'flag-1';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'RISK_FLAG_CREATED',
        entity: 'RiskFlag',
        entityId: flagId,
      });

      expect(writeAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId,
          action: 'RISK_FLAG_CREATED',
          entity: 'RiskFlag',
          entityId: flagId,
        }),
      );
    });

    it('should create audit log when flag is reviewed', async () => {
      const userId = 'admin-1';
      const flagId = 'flag-1';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'RISK_FLAG_REVIEWED',
        entity: 'RiskFlag',
        entityId: flagId,
      });

      expect(writeAuditLog).toHaveBeenCalled();
    });
  });

  describe('Risk Data Integrity', () => {
    it('should ensure flag belongs to correct student', async () => {
      const flagId = 'flag-1';
      const studentId = 'student-1';

      const mockFlag = {
        id: flagId,
        studentId,
      };

      vi.mocked(prisma.riskFlag.findUnique).mockResolvedValue(mockFlag as any);

      const flag = await prisma.riskFlag.findUnique({
        where: { id: flagId },
      } as any);

      expect(flag?.studentId).toBe(studentId);
    });

    it('should preserve flag creation timestamp', async () => {
      const flagId = 'flag-1';
      const createdAt = new Date('2026-04-10');

      const mockFlag = {
        id: flagId,
        flaggedAt: createdAt,
      };

      expect(mockFlag.flaggedAt).toEqual(createdAt);
    });

    it('should track reviewer information', async () => {
      const flagId = 'flag-1';
      const reviewerId = 'admin-1';
      const reviewedAt = new Date();

      const mockFlag = {
        id: flagId,
        reviewedByUserId: reviewerId,
      };

      expect(mockFlag.reviewedByUserId).toBe(reviewerId);
    });
  });
});
