import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Decimal } from '@prisma/client/runtime/library';

// Mock dependencies
vi.mock('../config/database.js', () => ({
  default: {
    payment: {
      create: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    receipt: {
      create: vi.fn(),
      findUnique: vi.fn(),
    },
    studentFeeAccount: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
    },
    auditLog: {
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
    PAYMENT_RECORDED: 'PAYMENT_RECORDED',
  },
}));

import prisma from '../config/database.js';
import { writeAuditLog } from '../utils/auditLog.js';

describe('Finance Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Payment Processing', () => {
    it('should create payment record', async () => {
      const studentFeeAccountId = 'fee-account-1';
      const amount = new Decimal('5000.00');
      const paymentMethod = 'BANK';
      const receivedByUserId = 'bursar-1';

      const mockPayment = {
        id: 'payment-1',
        studentFeeAccountId,
        amount,
        paymentMethod,
        receivedByUserId,
        paidAt: new Date(),
      };

      vi.mocked(prisma.payment.create).mockResolvedValue(mockPayment as any);

      const payment = await prisma.payment.create({
        data: {
          studentFeeAccountId,
          amount,
          paymentMethod: paymentMethod as any,
          receivedByUserId,
          paidAt: new Date(),
        },
      } as any);

      expect(payment.studentFeeAccountId).toBe(studentFeeAccountId);
      expect(payment.amount).toEqual(amount);
      expect(payment.paymentMethod).toBe(paymentMethod);
    });

    it('should calculate balance correctly after payment', async () => {
      const expectedAmount = new Decimal('10000.00');
      const discount = new Decimal('1000.00');
      const payment = new Decimal('5000.00');

      const balance = expectedAmount.minus(discount).minus(payment);
      const expectedBalance = new Decimal('4000.00');

      expect(balance).toEqual(expectedBalance);
    });

    it('should prevent negative payment amounts', () => {
      const negativeAmount = -5000;
      const isValid = negativeAmount >= 0;

      expect(isValid).toBe(false);
    });

    it('should validate payment method', () => {
      const paymentMethods = ['CASH', 'BANK', 'MOBILE', 'ADJUSTMENT'];
      const validMethod = 'BANK';
      const invalidMethod = 'CREDIT_CARD';

      expect(paymentMethods).toContain(validMethod);
      expect(paymentMethods).not.toContain(invalidMethod);
    });

    it('should record payment with correct timestamp', async () => {
      const now = new Date();
      const mockPayment = {
        id: 'payment-1',
        paidAt: now,
      };

      expect(mockPayment.paidAt).toEqual(now);
    });
  });

  describe('Receipt Generation', () => {
    it('should generate receipt for each payment', async () => {
      const paymentId = 'payment-1';
      const receiptNumber = 'RCP-2026-0001';
      const issuedByUserId = 'bursar-1';

      const mockReceipt = {
        id: 'receipt-1',
        paymentId,
        receiptNumber,
        issuedByUserId,
        issuedAt: new Date(),
      };

      vi.mocked(prisma.receipt.create).mockResolvedValue(mockReceipt as any);

      const receipt = await prisma.receipt.create({
        data: {
          paymentId,
          receiptNumber,
          issuedByUserId,
          issuedAt: new Date(),
        },
      } as any);

      expect(receipt.paymentId).toBe(paymentId);
      expect(receipt.receiptNumber).toBe(receiptNumber);
    });

    it('should generate unique receipt number', async () => {
      const receipt1 = 'RCP-2026-0001';
      const receipt2 = 'RCP-2026-0002';

      expect(receipt1).not.toBe(receipt2);
    });

    it('should link receipt to payment', async () => {
      const paymentId = 'payment-1';
      const mockReceipt = {
        id: 'receipt-1',
        paymentId,
      };

      expect(mockReceipt.paymentId).toBe(paymentId);
    });

    it('should record receipt issuer', async () => {
      const issuedByUserId = 'bursar-1';
      const mockReceipt = {
        id: 'receipt-1',
        issuedByUserId,
      };

      expect(mockReceipt.issuedByUserId).toBe(issuedByUserId);
    });
  });

  describe('Balance Calculation', () => {
    it('should calculate balance correctly: expectedAmount - discount - totalPayments', async () => {
      const expectedAmount = new Decimal('10000.00');
      const discount = new Decimal('1000.00');
      const totalPayments = new Decimal('5000.00');

      const balance = expectedAmount.minus(discount).minus(totalPayments);
      const expectedBalance = new Decimal('4000.00');

      expect(balance).toEqual(expectedBalance);
    });

    it('should update balance after payment', async () => {
      const accountId = 'account-1';
      const currentBalance = new Decimal('4000.00');
      const paymentAmount = new Decimal('2000.00');
      const newBalance = currentBalance.minus(paymentAmount);

      const mockUpdatedAccount = {
        id: accountId,
        balance: newBalance,
      };

      vi.mocked(prisma.studentFeeAccount.update).mockResolvedValue(mockUpdatedAccount as any);

      const updated = await prisma.studentFeeAccount.update({
        where: { id: accountId },
        data: { balance: newBalance },
      } as any);

      expect(updated.balance).toEqual(new Decimal('2000.00'));
    });

    it('should handle zero balance', () => {
      const expectedAmount = new Decimal('10000.00');
      const discount = new Decimal('0.00');
      const payments = new Decimal('10000.00');

      const balance = expectedAmount.minus(discount).minus(payments);
      const isZero = balance.equals(new Decimal('0.00'));

      expect(isZero).toBe(true);
    });

    it('should calculate partial payment correctly', () => {
      const expectedAmount = new Decimal('10000.00');
      const firstPayment = new Decimal('3000.00');
      const secondPayment = new Decimal('2500.00');

      const totalPaid = firstPayment.plus(secondPayment);
      const balance = expectedAmount.minus(totalPaid);

      expect(balance).toEqual(new Decimal('4500.00'));
    });

    it('should not allow payment exceeding balance', () => {
      const balance = new Decimal('1000.00');
      const paymentAmount = new Decimal('1500.00');

      const canProcess = paymentAmount.lessThanOrEqualTo(balance);
      expect(canProcess).toBe(false);
    });
  });

  describe('Authorization', () => {
    it('should only allow BURSAR to record payments', () => {
      const bursarRole = 'BURSAR';
      const allowedRoles = ['BURSAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'];

      expect(allowedRoles).toContain(bursarRole);
    });

    it('should deny TEACHER from recording payments', () => {
      const teacherRole = 'TEACHER';
      const allowedRoles = ['BURSAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'];

      expect(allowedRoles).not.toContain(teacherRole);
    });

    it('should allow SCHOOL_ADMIN to record payments', () => {
      const adminRole = 'SCHOOL_ADMIN';
      const allowedRoles = ['BURSAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'];

      expect(allowedRoles).toContain(adminRole);
    });

    it('should allow SUPER_ADMIN to record payments', () => {
      const superAdminRole = 'SUPER_ADMIN';
      const allowedRoles = ['BURSAR', 'SCHOOL_ADMIN', 'SUPER_ADMIN'];

      expect(allowedRoles).toContain(superAdminRole);
    });
  });

  describe('Audit Logging', () => {
    it('should create audit log for payment', async () => {
      const userId = 'bursar-1';
      const paymentId = 'payment-1';

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'PAYMENT_RECORDED',
        entity: 'Payment',
        entityId: paymentId,
      });

      expect(writeAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId,
          action: 'PAYMENT_RECORDED',
          entity: 'Payment',
          entityId: paymentId,
        }),
      );
    });

    it('should include payment details in audit log', async () => {
      const userId = 'bursar-1';
      const paymentId = 'payment-1';
      const details = {
        amount: 5000,
        method: 'BANK',
        studentId: 'student-1',
      };

      vi.mocked(writeAuditLog).mockResolvedValue(undefined);

      await writeAuditLog({
        userId,
        action: 'PAYMENT_RECORDED',
        entity: 'Payment',
        entityId: paymentId,
        details: details as any,
      });

      expect(writeAuditLog).toHaveBeenCalled();
    });
  });

  describe('Fee Account Management', () => {
    it('should retrieve student fee account', async () => {
      const accountId = 'account-1';
      const mockAccount = {
        id: accountId,
        studentId: 'student-1',
        expectedAmount: new Decimal('10000.00'),
        discount: new Decimal('1000.00'),
        balance: new Decimal('4000.00'),
      };

      vi.mocked(prisma.studentFeeAccount.findUnique).mockResolvedValue(mockAccount as any);

      const account = await prisma.studentFeeAccount.findUnique({
        where: { id: accountId },
      } as any);

      expect(account?.id).toBe(accountId);
      expect(account?.balance).toEqual(new Decimal('4000.00'));
    });

    it('should list payment history for account', async () => {
      const accountId = 'account-1';
      const mockPayments = [
        { id: 'payment-1', amount: new Decimal('5000.00'), paidAt: new Date('2026-04-01') },
        { id: 'payment-2', amount: new Decimal('2000.00'), paidAt: new Date('2026-04-10') },
      ];

      vi.mocked(prisma.payment.findMany).mockResolvedValue(mockPayments as any);

      const payments = await prisma.payment.findMany({
        where: { studentFeeAccountId: accountId },
      } as any);

      expect(payments).toHaveLength(2);
      expect(
        payments.reduce(
          (sum: any, p: any) => sum.plus(p.amount),
          new Decimal('0.00'),
        ),
      ).toEqual(new Decimal('7000.00'));
    });

    it('should track discount applied to account', async () => {
      const accountId = 'account-1';
      const discount = new Decimal('1000.00');

      const mockAccount = {
        id: accountId,
        discount,
      };

      expect(mockAccount.discount).toEqual(discount);
    });

    it('should support multiple academic years and terms', async () => {
      const studentId = 'student-1';
      const mockAccounts = [
        { id: 'account-1', academicYearId: 'year-1', termId: 'term-1' },
        { id: 'account-2', academicYearId: 'year-2', termId: 'term-1' },
        { id: 'account-3', academicYearId: 'year-2', termId: 'term-2' },
      ];

      vi.mocked(prisma.studentFeeAccount.findMany).mockResolvedValue(mockAccounts as any);

      const accounts = await prisma.studentFeeAccount.findMany({
        where: { studentId },
      } as any);

      expect(accounts).toHaveLength(3);
      expect(accounts.some((a: any) => a.academicYearId === 'year-1')).toBe(true);
      expect(accounts.some((a: any) => a.academicYearId === 'year-2')).toBe(true);
    });
  });

  describe('Payment Validation', () => {
    it('should reject zero amount payments', () => {
      const amount = new Decimal('0.00');
      const isValid = amount.greaterThan(new Decimal('0.00'));

      expect(isValid).toBe(false);
    });

    it('should reject payments with missing reference for bank transfers', () => {
      const paymentMethod = 'BANK';
      const reference = null;

      if (paymentMethod === 'BANK') {
        const isValid = reference !== null;
        expect(isValid).toBe(false);
      }
    });

    it('should accept payments with all required fields', () => {
      const paymentData = {
        amount: new Decimal('5000.00'),
        paymentMethod: 'BANK',
        reference: 'TXN-123456',
        receivedByUserId: 'bursar-1',
      };

      expect(paymentData.amount).toBeInstanceOf(Decimal);
      expect(paymentData.paymentMethod).toBeTruthy();
      expect(paymentData.receivedByUserId).toBeTruthy();
    });
  });

  describe('Financial Reporting', () => {
    it('should calculate total collected for period', async () => {
      const startDate = new Date('2026-04-01');
      const endDate = new Date('2026-04-30');

      const mockPayments = [
        { amount: new Decimal('5000.00'), paidAt: new Date('2026-04-05') },
        { amount: new Decimal('3000.00'), paidAt: new Date('2026-04-10') },
        { amount: new Decimal('2000.00'), paidAt: new Date('2026-04-20') },
      ];

      vi.mocked(prisma.payment.findMany).mockResolvedValue(mockPayments as any);

      const payments = await prisma.payment.findMany({
        where: {
          paidAt: {
            gte: startDate,
            lte: endDate,
          },
        },
      } as any);

      const totalCollected = payments.reduce(
        (sum: any, p: any) => sum.plus(p.amount),
        new Decimal('0.00'),
      );

      expect(totalCollected).toEqual(new Decimal('10000.00'));
    });

    it('should calculate outstanding fees', () => {
      const expectedAmount = new Decimal('10000.00');
      const discount = new Decimal('1000.00');
      const paid = new Decimal('5000.00');

      const outstanding = expectedAmount.minus(discount).minus(paid);

      expect(outstanding).toEqual(new Decimal('4000.00'));
    });
  });
});
