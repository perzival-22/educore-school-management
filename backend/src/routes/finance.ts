import { Router, Request, Response } from 'express';
import { z } from 'zod';
import PDFDocument from 'pdfkit';
import { Readable } from 'stream';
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
const accountFilterSchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  classId: z.string().optional(),
  status: z.enum(['PAID', 'PENDING', 'OVERDUE']).optional(),
  hasArrears: z.enum(['true', 'false']).optional().transform((val) => (val ? val === 'true' : undefined)),
});

const paymentSchema = z.object({
  studentFeeAccountId: z.string().min(1, 'Student fee account ID is required'),
  amount: z.number().positive('Amount must be greater than 0'),
  paymentMethod: z.enum(['CASH', 'BANK', 'MOBILE', 'ADJUSTMENT']),
  reference: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

const paymentsFilterSchema = z.object({
  page: z.string().regex(/^\d+$/, 'Page must be a number').transform(Number).optional(),
  limit: z.string().regex(/^\d+$/, 'Limit must be a number').transform(Number).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  method: z.enum(['CASH', 'BANK', 'MOBILE', 'ADJUSTMENT']).optional(),
});

const feeStructureSchema = z.object({
  termId: z.string().min(1, 'Term ID is required'),
  academicYearId: z.string().min(1, 'Academic year ID is required'),
  feeCategory: z.string().min(1, 'Fee category is required'),
  amount: z.number().positive('Amount must be greater than 0'),
  description: z.string().optional().nullable(),
});

const generateAccountsSchema = z.object({
  termId: z.string().min(1, 'Term ID is required'),
  academicYearId: z.string().min(1, 'Academic year ID is required'),
  classId: z.string().optional(),
});

const studentIdParamSchema = z.object({
  studentId: z.string().min(1, 'Student ID is required'),
});

const receiptIdParamSchema = z.object({
  id: z.string().min(1, 'Receipt ID is required'),
});

const exportFilterSchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  classId: z.string().optional(),
});

type AccountFilterQuery = z.infer<typeof accountFilterSchema>;
type PaymentRequest = z.infer<typeof paymentSchema>;
type PaymentsFilterQuery = z.infer<typeof paymentsFilterSchema>;
type FeeStructureRequest = z.infer<typeof feeStructureSchema>;
type GenerateAccountsRequest = z.infer<typeof generateAccountsSchema>;

/**
 * GET /finance/accounts
 * List student fee accounts with filtering
 */
router.get(
  '/accounts',
  authenticate,
  authorize('BURSAR', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ query: accountFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = ((req.query as unknown as AccountFilterQuery).page || 1) as number;
    const limit = ((req.query as unknown as AccountFilterQuery).limit || 10) as number;
    const classId = (req.query as unknown as AccountFilterQuery).classId;
    const status = (req.query as unknown as AccountFilterQuery).status;
    const hasArrears = (req.query as unknown as AccountFilterQuery).hasArrears;

    const skip = (page - 1) * limit;

    // Build where filter
    const where: Record<string, unknown> = {};

    if (classId) {
      where.student = {
        currentClassId: classId,
      };
    }

    // Get total count
    const total = await prisma.studentFeeAccount.count({ where });

    // Get paginated accounts
    const accounts = await prisma.studentFeeAccount.findMany({
      where,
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
        term: {
          select: {
            id: true,
            name: true,
          },
        },
        academicYear: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    });

    // Filter by status and arrears in memory
    let filteredAccounts = accounts;

    if (status) {
      filteredAccounts = filteredAccounts.filter((account) => {
        if (status === 'PAID') return account.balance.toNumber() === 0;
        if (status === 'PENDING') return account.balance.toNumber() > 0 && account.balance.toNumber() < account.expectedAmount.toNumber();
        if (status === 'OVERDUE') return account.balance.toNumber() > 0; // Assuming all non-zero are overdue
        return true;
      });
    }

    if (hasArrears !== undefined) {
      filteredAccounts = filteredAccounts.filter((account) => {
        const hasArrear = account.balance.toNumber() > 0;
        return hasArrear === hasArrears;
      });
    }

    // Format response
    const formattedAccounts = filteredAccounts.map((account) => ({
      id: account.id,
      studentId: account.studentId,
      student: account.student,
      term: account.term,
      academicYear: account.academicYear,
      expectedAmount: account.expectedAmount.toNumber(),
      discount: account.discount.toNumber(),
      balance: account.balance.toNumber(),
      paid: (account.expectedAmount.toNumber() - account.discount.toNumber() - account.balance.toNumber()),
      status: account.balance.toNumber() === 0 ? 'PAID' : account.balance.toNumber() === (account.expectedAmount.toNumber() - account.discount.toNumber()) ? 'PENDING' : 'PARTIAL',
    }));

    res.status(200).json({
      success: true,
      data: formattedAccounts,
      pagination: {
        page,
        limit,
        total: filteredAccounts.length,
        pages: Math.ceil(filteredAccounts.length / limit),
      },
    });
  }),
);

/**
 * GET /finance/accounts/:studentId
 * Get a student's fee accounts across terms
 */
router.get(
  '/accounts/:studentId',
  authenticate,
  requireAuth,
  validate({ params: studentIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentId } = req.params as unknown as { studentId: string };

    // Check student exists
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      include: { currentClass: true },
    });

    if (!student) {
      throw new NotFoundError('Student not found');
    }

    // Get all fee accounts for this student
    const accounts = await prisma.studentFeeAccount.findMany({
      where: { studentId },
      include: {
        term: {
          select: {
            id: true,
            name: true,
          },
        },
        academicYear: {
          select: {
            id: true,
            name: true,
          },
        },
        payments: {
          include: {
            receipt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Format response with payment history
    const formattedAccounts = accounts.map((account) => ({
      id: account.id,
      term: account.term,
      academicYear: account.academicYear,
      expectedAmount: account.expectedAmount.toNumber(),
      discount: account.discount.toNumber(),
      balance: account.balance.toNumber(),
      paid: (account.expectedAmount.toNumber() - account.discount.toNumber() - account.balance.toNumber()),
      payments: account.payments.map((payment) => ({
        id: payment.id,
        amount: payment.amount.toNumber(),
        paymentMethod: payment.paymentMethod,
        reference: payment.reference,
        paidAt: payment.paidAt,
        receipt: payment.receipt ? {
          id: payment.receipt.id,
          receiptNumber: payment.receipt.receiptNumber,
        } : null,
      })),
    }));

    res.status(200).json({
      success: true,
      data: {
        student: {
          id: student.id,
          firstName: student.firstName,
          lastName: student.lastName,
          admissionNumber: student.admissionNumber,
          class: student.currentClass,
        },
        accounts: formattedAccounts,
      },
    });
  }),
);

/**
 * POST /finance/payments
 * Record a payment
 */
router.post(
  '/payments',
  authenticate,
  authorize('BURSAR', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ body: paymentSchema }),
  asyncHandler(async (req: Request<{}, {}, PaymentRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { studentFeeAccountId, amount, paymentMethod, reference, notes } = req.body;

    // Get fee account
    const feeAccount = await prisma.studentFeeAccount.findUnique({
      where: { id: studentFeeAccountId },
      include: {
        student: true,
      },
    });

    if (!feeAccount) {
      throw new NotFoundError('Student fee account not found');
    }

    // Use transaction to create payment and receipt
    const result = await prisma.$transaction(async (tx) => {
      // Create payment
      const payment = await tx.payment.create({
        data: {
          studentFeeAccountId,
          amount,
          paymentMethod: paymentMethod as any,
          reference: reference || null,
          receivedByUserId: req.user!.id,
          notes: notes || null,
        },
      });

      // Update fee account balance
      const newBalance = feeAccount.balance.toNumber() - amount;
      await tx.studentFeeAccount.update({
        where: { id: studentFeeAccountId },
        data: {
          balance: newBalance < 0 ? 0 : newBalance,
          updatedAt: new Date(),
        },
      });

      // Generate receipt number (school-code-date-sequential)
      const lastReceipt = await tx.receipt.findFirst({
        orderBy: { createdAt: 'desc' },
        take: 1,
      });

      const receiptNumber = `RCP-${new Date().getFullYear()}-${String(
        (parseInt(lastReceipt?.receiptNumber.split('-')[2] || '0') || 0) + 1,
      ).padStart(5, '0')}`;

      // Create receipt
      const receipt = await tx.receipt.create({
        data: {
          paymentId: payment.id,
          receiptNumber,
          issuedByUserId: req.user!.id,
        },
      });

      return { payment, receipt };
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'Payment',
      entityId: result.payment.id,
      details: {
        studentFeeAccountId,
        amount,
        paymentMethod,
        receiptNumber: result.receipt.receiptNumber,
        studentName: `${feeAccount.student.firstName} ${feeAccount.student.lastName}`,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      data: {
        paymentId: result.payment.id,
        receiptNumber: result.receipt.receiptNumber,
        amount: amount,
        balance: Math.max(0, feeAccount.balance.toNumber() - amount),
        paidAt: result.payment.paidAt,
      },
    });
  }),
);

/**
 * GET /finance/payments
 * List payments with filtering
 */
router.get(
  '/payments',
  authenticate,
  authorize('BURSAR', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ query: paymentsFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const page = ((req.query as unknown as PaymentsFilterQuery).page || 1) as number;
    const limit = ((req.query as unknown as PaymentsFilterQuery).limit || 10) as number;
    const startDate = (req.query as unknown as PaymentsFilterQuery).startDate;
    const endDate = (req.query as unknown as PaymentsFilterQuery).endDate;
    const method = (req.query as unknown as PaymentsFilterQuery).method;

    const skip = (page - 1) * limit;

    // Build where filter
    const where: Record<string, unknown> = {};

    if (startDate || endDate) {
      where.paidAt = {};
      if (startDate) (where.paidAt as any).gte = new Date(startDate);
      if (endDate) (where.paidAt as any).lte = new Date(endDate);
    }

    if (method) {
      where.paymentMethod = method;
    }

    // Get total count
    const total = await prisma.payment.count({ where });

    // Get paginated payments
    const payments = await prisma.payment.findMany({
      where,
      include: {
        studentFeeAccount: {
          include: {
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                admissionNumber: true,
              },
            },
            term: {
              select: { id: true, name: true },
            },
          },
        },
        receipt: true,
      },
      orderBy: { paidAt: 'desc' },
      skip,
      take: limit,
    });

    // Format response
    const formattedPayments = payments.map((payment) => ({
      id: payment.id,
      student: payment.studentFeeAccount.student,
      amount: payment.amount.toNumber(),
      paymentMethod: payment.paymentMethod,
      reference: payment.reference,
      receipt: payment.receipt ? {
        id: payment.receipt.id,
        receiptNumber: payment.receipt.receiptNumber,
      } : null,
      paidAt: payment.paidAt,
      term: payment.studentFeeAccount.term,
    }));

    res.status(200).json({
      success: true,
      data: formattedPayments,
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
 * GET /finance/receipts/:id
 * Get receipt details
 */
router.get(
  '/receipts/:id',
  authenticate,
  requireAuth,
  validate({ params: receiptIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params as unknown as { id: string };

    // Get receipt with related data
    const receipt = await prisma.receipt.findUnique({
      where: { id },
      include: {
        payment: {
          include: {
            studentFeeAccount: {
              include: {
                student: true,
              },
            },
            receivedBy: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        issuedBy: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!receipt) {
      throw new NotFoundError('Receipt not found');
    }

    res.status(200).json({
      success: true,
      data: {
        id: receipt.id,
        receiptNumber: receipt.receiptNumber,
        issuedAt: receipt.issuedAt,
        issuedBy: `${receipt.issuedBy.firstName} ${receipt.issuedBy.lastName}`,
        payment: {
          id: receipt.payment.id,
          amount: receipt.payment.amount.toNumber(),
          paymentMethod: receipt.payment.paymentMethod,
          reference: receipt.payment.reference,
          paidAt: receipt.payment.paidAt,
          receivedBy: `${receipt.payment.receivedBy.firstName} ${receipt.payment.receivedBy.lastName}`,
        },
        student: {
          id: receipt.payment.studentFeeAccount.student.id,
          firstName: receipt.payment.studentFeeAccount.student.firstName,
          lastName: receipt.payment.studentFeeAccount.student.lastName,
          admissionNumber: receipt.payment.studentFeeAccount.student.admissionNumber,
        },
      },
    });
  }),
);

/**
 * GET /finance/receipts/:id/pdf
 * Generate receipt PDF
 */
router.get(
  '/receipts/:id/pdf',
  authenticate,
  requireAuth,
  validate({ params: receiptIdParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const { id } = req.params as unknown as { id: string };

    // Get receipt with related data
    const receipt = await prisma.receipt.findUnique({
      where: { id },
      include: {
        payment: {
          include: {
            studentFeeAccount: {
              include: {
                student: true,
              },
            },
            receivedBy: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        issuedBy: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!receipt) {
      throw new NotFoundError('Receipt not found');
    }

    // Create PDF
    const doc = new PDFDocument();

    // Add content to PDF
    doc.fontSize(20).font('Helvetica-Bold').text('RECEIPT', { align: 'center' });
    doc.moveDown(0.5);

    // School name (placeholder)
    doc.fontSize(12).font('Helvetica').text('EduCore School', { align: 'center' });
    doc.moveDown(1);

    // Receipt number and date
    doc.fontSize(10);
    doc.text(`Receipt Number: ${receipt.receiptNumber}`);
    doc.text(`Issued Date: ${new Date(receipt.issuedAt).toLocaleDateString()}`);
    doc.moveDown(1);

    // Student information
    doc.font('Helvetica-Bold').text('Student Information:');
    doc.font('Helvetica');
    doc.text(`Name: ${receipt.payment.studentFeeAccount.student.firstName} ${receipt.payment.studentFeeAccount.student.lastName}`);
    doc.text(`Admission Number: ${receipt.payment.studentFeeAccount.student.admissionNumber}`);
    doc.moveDown(1);

    // Payment information
    doc.font('Helvetica-Bold').text('Payment Details:');
    doc.font('Helvetica');
    const amountFormatted = receipt.payment.amount.toNumber().toFixed(2);
    doc.text(`Amount: ${amountFormatted}`);
    doc.text(`Payment Method: ${receipt.payment.paymentMethod}`);
    if (receipt.payment.reference) {
      doc.text(`Reference: ${receipt.payment.reference}`);
    }
    doc.text(`Paid Date: ${new Date(receipt.payment.paidAt).toLocaleDateString()}`);
    doc.moveDown(1);

    // Authorized by
    doc.font('Helvetica-Bold').text('Issued By:');
    doc.font('Helvetica');
    doc.text(`${receipt.issuedBy.firstName} ${receipt.issuedBy.lastName}`);
    doc.moveDown(2);

    // Footer
    doc.fontSize(8).text('Thank you for your payment', { align: 'center' });
    doc.text('This is an official receipt from EduCore School Management System', { align: 'center' });

    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=receipt-${receipt.receiptNumber}.pdf`);

    // Pipe PDF to response
    doc.pipe(res);
    doc.end();
  }),
);

/**
 * GET /finance/summary
 * Get finance dashboard summary
 */
router.get(
  '/summary',
  authenticate,
  authorize('BURSAR', 'SCHOOL_ADMIN'),
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    // Get all fee accounts
    const accounts = await prisma.studentFeeAccount.findMany();

    // Calculate totals
    let totalExpected = 0;
    let totalBalance = 0;

    for (const account of accounts) {
      totalExpected += account.expectedAmount.toNumber();
      totalBalance += account.balance.toNumber();
    }

    const totalCollected = totalExpected - totalBalance;
    const collectionRate = totalExpected > 0 ? ((totalCollected / totalExpected) * 100).toFixed(2) : 0;

    // Get recent payments
    const recentPayments = await prisma.payment.findMany({
      take: 5,
      orderBy: { paidAt: 'desc' },
      include: {
        studentFeeAccount: {
          include: {
            student: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalExpected: totalExpected,
          totalCollected: totalCollected,
          totalOutstanding: totalBalance,
          collectionRate: collectionRate,
          accountsCount: accounts.length,
        },
        recentPayments: recentPayments.map((payment) => ({
          id: payment.id,
          studentName: `${payment.studentFeeAccount.student.firstName} ${payment.studentFeeAccount.student.lastName}`,
          amount: payment.amount.toNumber(),
          paymentMethod: payment.paymentMethod,
          paidAt: payment.paidAt,
        })),
      },
    });
  }),
);

/**
 * GET /finance/export
 * Export finance data as CSV
 */
router.get(
  '/export',
  authenticate,
  authorize('BURSAR', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ query: exportFilterSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }

    const classId = (req.query as any).classId;
    const startDate = (req.query as any).startDate;
    const endDate = (req.query as any).endDate;

    // Get accounts with filter
    const where: Record<string, unknown> = {};
    if (classId) {
      where.student = {
        currentClassId: classId,
      };
    }

    const accounts = await prisma.studentFeeAccount.findMany({
      where,
      include: {
        student: true,
        term: true,
        academicYear: true,
      },
    });

    // Build CSV
    const headers = [
      'Student Name',
      'Admission Number',
      'Class',
      'Term',
      'Academic Year',
      'Expected Amount',
      'Discount',
      'Paid Amount',
      'Balance',
    ];

    const rows = accounts.map((account) => [
      `${account.student.firstName} ${account.student.lastName}`,
      account.student.admissionNumber,
      account.student.currentClassId || 'N/A',
      account.term.name,
      account.academicYear.name,
      account.expectedAmount.toNumber(),
      account.discount.toNumber(),
      (account.expectedAmount.toNumber() - account.discount.toNumber() - account.balance.toNumber()),
      account.balance.toNumber(),
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) =>
        row.map((cell) => (typeof cell === 'string' && cell.includes(',') ? `"${cell}"` : cell)).join(','),
      ),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=finance-export-${new Date().toISOString().split('T')[0]}.csv`);
    res.send(csvContent);
  }),
);

/**
 * POST /finance/fee-structures
 * Create a fee structure
 */
router.post(
  '/fee-structures',
  authenticate,
  authorize('BURSAR', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ body: feeStructureSchema }),
  asyncHandler(async (req: Request<{}, {}, FeeStructureRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }
    if (!req.user.schoolId) {
      throw new ForbiddenError('You must belong to a school to access this resource');
    }

    const { termId, academicYearId, feeCategory, amount, description } = req.body;

    // Get school from user
    const school = await prisma.school.findUnique({
      where: { id: req.user.schoolId },
    });

    if (!school) {
      throw new NotFoundError('School not found');
    }

    // Verify term and academic year
    const [term, academicYear] = await Promise.all([
      prisma.term.findUnique({ where: { id: termId } }),
      prisma.academicYear.findUnique({ where: { id: academicYearId } }),
    ]);

    if (!term) throw new NotFoundError('Term not found');
    if (!academicYear) throw new NotFoundError('Academic year not found');

    // Create fee structure
    const feeStructure = await prisma.feeStructure.create({
      data: {
        schoolId: school.id,
        termId,
        academicYearId,
        feeCategory,
        amount,
        description: description || null,
      },
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'FeeStructure',
      entityId: feeStructure.id,
      details: {
        feeCategory,
        amount,
        termId,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Fee structure created successfully',
      data: {
        id: feeStructure.id,
        feeCategory,
        amount: amount,
        description,
      },
    });
  }),
);

/**
 * GET /finance/fee-structures
 * List fee structures
 */
router.get(
  '/fee-structures',
  authenticate,
  authorize('BURSAR', 'SCHOOL_ADMIN'),
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }
    if (!req.user.schoolId) {
      throw new ForbiddenError('You must belong to a school to access this resource');
    }

    const feeStructures = await prisma.feeStructure.findMany({
      where: { schoolId: req.user.schoolId },
      include: {
        term: {
          select: { id: true, name: true },
        },
        academicYear: {
          select: { id: true, name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = feeStructures.map((fs) => ({
      id: fs.id,
      feeCategory: fs.feeCategory,
      amount: fs.amount.toNumber(),
      description: fs.description,
      term: fs.term,
      academicYear: fs.academicYear,
      createdAt: fs.createdAt,
    }));

    res.status(200).json({
      success: true,
      data: formatted,
    });
  }),
);

/**
 * POST /finance/accounts/generate
 * Generate fee accounts for all students in a term
 */
router.post(
  '/accounts/generate',
  authenticate,
  authorize('BURSAR', 'SCHOOL_ADMIN'),
  requireAuth,
  validate({ body: generateAccountsSchema }),
  asyncHandler(async (req: Request<{}, {}, GenerateAccountsRequest>, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError('User not authenticated');
    }
    if (!req.user.schoolId) {
      throw new ForbiddenError('You must belong to a school to access this resource');
    }

    const { termId, academicYearId, classId } = req.body;

    // Verify term and academic year
    const [term, academicYear] = await Promise.all([
      prisma.term.findUnique({ where: { id: termId } }),
      prisma.academicYear.findUnique({ where: { id: academicYearId } }),
    ]);

    if (!term) throw new NotFoundError('Term not found');
    if (!academicYear) throw new NotFoundError('Academic year not found');

    // Get fee structures for this term
    const feeStructures = await prisma.feeStructure.findMany({
      where: {
        termId,
        academicYearId,
        schoolId: req.user.schoolId,
      },
    });

    if (feeStructures.length === 0) {
      throw new ValidationError('No fee structures found for this term');
    }

    // Calculate total expected amount
    const totalAmount = feeStructures.reduce((sum, fs) => sum + fs.amount.toNumber(), 0);

    // Get students (filter by class if provided)
    const where: Record<string, unknown> = {
      schoolId: req.user.schoolId,
      enrollmentStatus: 'ACTIVE',
    };

    if (classId) {
      where.currentClassId = classId;
    }

    const students = await prisma.student.findMany({
      where,
    });

    // Generate accounts in transaction
    const result = await prisma.$transaction(async (tx) => {
      let createdCount = 0;
      let skippedCount = 0;

      for (const student of students) {
        // Check if account already exists
        const existing = await tx.studentFeeAccount.findFirst({
          where: {
            studentId: student.id,
            termId,
            academicYearId,
          },
        });

        if (existing) {
          skippedCount += 1;
          continue;
        }

        // Create fee account
        await tx.studentFeeAccount.create({
          data: {
            studentId: student.id,
            termId,
            academicYearId,
            expectedAmount: totalAmount,
            discount: 0,
            balance: totalAmount,
          },
        });

        createdCount += 1;
      }

      return { createdCount, skippedCount };
    });

    // Audit log
    await writeAuditLog({
      userId: req.user.id,
      action: AuditAction.CREATE,
      entity: 'StudentFeeAccount',
      entityId: 'batch-generate',
      details: {
        termId,
        academicYearId,
        classId: classId || 'all-classes',
        createdCount: result.createdCount,
        skippedCount: result.skippedCount,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Fee accounts generated successfully',
      data: {
        totalExpected: totalAmount,
        createdCount: result.createdCount,
        skippedCount: result.skippedCount,
      },
    });
  }),
);

export default router;
