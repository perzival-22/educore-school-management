# EduCore API Routes Integration Guide

## Overview
Four complete API route modules have been implemented for the EduCore School Management System:
- **Attendance Routes** (850 lines)
- **Grades Routes** (714 lines)
- **Comments Routes** (382 lines)
- **Finance Routes** (1041 lines)

## Files Created

### Location
All route files are in `src/routes/`:
```
backend/src/routes/
├── attendance.ts    (23 KB)
├── grades.ts        (20 KB)
├── comments.ts      (9.6 KB)
└── finance.ts       (29 KB)
```

## Integration Steps

### 1. Install Required Dependencies

The finance routes require `pdfkit` for PDF generation:

```bash
npm install pdfkit
npm install --save-dev @types/pdfkit
```

### 2. Import Routes in Main Server File

In your main server file (typically `src/index.ts` or `src/server.ts`):

```typescript
import express from 'express';
import { authenticate } from './middleware/auth.js';
import attendanceRouter from './routes/attendance.js';
import gradesRouter from './routes/grades.js';
import commentsRouter from './routes/comments.js';
import financeRouter from './routes/finance.js';

const app = express();

// Apply authentication middleware to all routes
app.use('/api', authenticate);

// Mount route handlers
app.use('/api/attendance', attendanceRouter);
app.use('/api/grades', gradesRouter);
app.use('/api/comments', commentsRouter);
app.use('/api/finance', financeRouter);

// ... rest of your server configuration
```

### 3. Verify Database Schema

All routes use the existing Prisma schema. Ensure your database is up to date:

```bash
npx prisma migrate deploy
```

The schema includes all required models:
- `AttendanceRecord`, `AttendanceEntry`
- `GradeItem`
- `Comment`
- `StudentFeeAccount`, `Payment`, `Receipt`, `FeeStructure`

### 4. Verify Required Middleware

All routes depend on existing middleware that should already be in place:

- `src/middleware/auth.ts` - Authentication and authorization
- `src/middleware/validate.ts` - Zod validation
- `src/middleware/errorHandler.ts` - Error handling
- `src/utils/auditLog.ts` - Audit logging
- `src/utils/logger.js` - Logging

### 5. Environment Configuration

Ensure your `.env` file includes:
```
DATABASE_URL=your_database_url
JWT_SECRET=your_jwt_secret
JWT_REFRESH_SECRET=your_refresh_secret
NODE_ENV=development
```

## API Endpoints Summary

### Attendance Routes (`/api/attendance`)
```
POST   /attendance/submit           - Submit class attendance
GET    /attendance/class/:classId   - Get class attendance records
GET    /attendance/student/:studentId - Get student attendance history
GET    /attendance/today            - Today's completion status (admin)
PUT    /attendance/:recordId        - Update attendance record
POST   /attendance/sync             - Sync offline submissions
GET    /attendance/summary          - Attendance statistics
```

### Grades Routes (`/api/grades`)
```
POST   /grades/entry               - Enter/update grades (batch)
GET    /grades/class/:classId      - Get class grades
GET    /grades/student/:studentId  - Get student grades
GET    /grades/report-card/:studentId/:termId - Generate report card
PUT    /grades/:id/lock            - Lock grade (HOD/Admin)
GET    /grades/summary             - Class performance summary
```

### Comments Routes (`/api/comments`)
```
GET    /comments/student/:studentId - Get student comments
POST   /comments                    - Create comment
PUT    /comments/:id               - Update comment
DELETE /comments/:id               - Delete comment
```

### Finance Routes (`/api/finance`)
```
GET    /finance/accounts                  - List fee accounts
GET    /finance/accounts/:studentId       - Student's accounts
POST   /finance/payments                  - Record payment
GET    /finance/payments                  - List payments
GET    /finance/receipts/:id              - Get receipt
GET    /finance/receipts/:id/pdf          - Download receipt PDF
GET    /finance/summary                   - Finance dashboard
GET    /finance/export                    - Export CSV
POST   /finance/fee-structures            - Create fee structure
GET    /finance/fee-structures            - List fee structures
POST   /finance/accounts/generate         - Batch generate accounts
```

## Authentication & Authorization

All endpoints require authentication via JWT token. Use the Bearer token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

### Role-Based Access Control (RBAC)

**Attendance Routes:**
- POST /submit: `TEACHER`, `SCHOOL_ADMIN`, `HEAD_OF_DEPARTMENT`
- GET /today: `SCHOOL_ADMIN`, `HEAD_OF_DEPARTMENT`
- Others: Authenticated users

**Grades Routes:**
- POST /entry: `TEACHER`, `SCHOOL_ADMIN`, `HEAD_OF_DEPARTMENT`
- PUT /:id/lock: `HEAD_OF_DEPARTMENT`, `SCHOOL_ADMIN`
- Others: Authenticated users

**Comments Routes:**
- POST /: `TEACHER`, `SCHOOL_ADMIN`, `HEAD_OF_DEPARTMENT`
- PUT /:id: Author or `SCHOOL_ADMIN`
- DELETE /:id: Author or `SCHOOL_ADMIN`
- GET: Authenticated users (parents see limited data)

**Finance Routes:**
- GET /accounts: `BURSAR`, `SCHOOL_ADMIN`
- POST /payments: `BURSAR`, `SCHOOL_ADMIN`
- POST /fee-structures: `BURSAR`, `SCHOOL_ADMIN`
- POST /accounts/generate: `BURSAR`, `SCHOOL_ADMIN`
- Others: Authenticated users

## Request & Response Formats

### Pagination
All list endpoints support pagination:

**Query Parameters:**
- `page` (default: 1)
- `limit` (default: 10)

**Response Format:**
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 50,
    "pages": 5
  }
}
```

### Error Handling
All endpoints use consistent error handling:

```json
{
  "success": false,
  "message": "Error description",
  "statusCode": 400
}
```

## Data Validation

All inputs are validated using Zod schemas. Invalid requests return 422 Unprocessable Entity with validation errors.

### Example: Submit Attendance

**Request:**
```json
POST /api/attendance/submit
{
  "classId": "class-uuid",
  "date": "2024-04-15T00:00:00Z",
  "entries": [
    {
      "studentId": "student-uuid",
      "status": "PRESENT",
      "notes": "Optional notes"
    }
  ]
}
```

**Response:**
```json
{
  "success": true,
  "message": "Attendance submitted successfully",
  "data": {
    "recordId": "record-uuid",
    "classId": "class-uuid",
    "date": "2024-04-15T00:00:00Z",
    "entriesCount": 1,
    "submittedAt": "2024-04-15T16:30:00Z"
  }
}
```

## Grade Calculation

Grades are automatically calculated based on component scores:

**Score Calculation:**
- Average of non-null component scores (assignmentScore, catScore, midtermScore, finalScore)

**Grade Assignment:**
- A: 80-100
- B: 65-79
- C: 50-64
- D: 35-49
- E: Below 35

## Finance Calculations

### Fee Account Balance
```
balance = expectedAmount - discount - (paid amount)
```

### Collection Rate
```
collectionRate = (totalCollected / totalExpected) * 100
```

### Receipt Generation
- Automatic receipt creation on payment
- Unique receipt number format: `RCP-YYYY-XXXXX`
- PDF generation using pdfkit library

## Audit Logging

All sensitive operations are automatically logged:
- Create/Update/Delete operations on grades, attendance, comments, payments
- User ID, timestamp, IP address, and detailed changes recorded
- Audit logs stored in `AuditLog` table

## Transaction Safety

Multiple operations use database transactions to ensure atomicity:
- Attendance submission with entries
- Grade batch entry processing
- Payment with balance update and receipt generation
- Fee account generation for multiple students

## Testing

### Example cURL Request

```bash
# Get attendance for a class
curl -X GET "http://localhost:3000/api/attendance/class/class-uuid" \
  -H "Authorization: Bearer <your-token>" \
  -H "Content-Type: application/json"

# Submit attendance
curl -X POST "http://localhost:3000/api/attendance/submit" \
  -H "Authorization: Bearer <your-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "classId": "class-uuid",
    "date": "2024-04-15T00:00:00Z",
    "entries": [
      {"studentId": "student-uuid", "status": "PRESENT"}
    ]
  }'

# Record payment
curl -X POST "http://localhost:3000/api/finance/payments" \
  -H "Authorization: Bearer <your-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "studentFeeAccountId": "account-uuid",
    "amount": 5000,
    "paymentMethod": "BANK",
    "reference": "TRF123456"
  }'
```

## Performance Considerations

### Database Indexes
All routes leverage the existing database indexes for optimal performance:
- Class queries indexed by classId, academicYearId
- Student queries indexed by schoolId, admissionNumber
- Date range queries on attendance and payment dates

### Pagination
All list endpoints use pagination to prevent large result sets:
- Default limit: 10 items per page
- Maximum efficient query results maintained

### Transaction Batching
Large operations (batch grades, attendance sync) process in transactions:
- Automatic rollback on partial failures
- Consistent state guaranteed

## Troubleshooting

### Common Issues

1. **Authentication Errors**
   - Verify JWT token is valid and not expired
   - Check Authorization header format: `Bearer <token>`
   - Ensure user has required role

2. **Validation Errors**
   - Review Zod schema error messages
   - Ensure all required fields are provided
   - Check data types match schema definitions

3. **Database Errors**
   - Verify all models exist in Prisma schema
   - Run migrations: `npx prisma migrate deploy`
   - Check database connection string

4. **PDF Generation Issues**
   - Ensure pdfkit is installed: `npm install pdfkit`
   - Check disk space for temporary files

## Code Quality

All routes follow production standards:
- ✓ Type-safe TypeScript throughout
- ✓ Comprehensive input validation (Zod)
- ✓ Proper error handling with custom errors
- ✓ Audit logging for compliance
- ✓ Transaction safety for data integrity
- ✓ Role-based access control
- ✓ SQL injection prevention (Prisma ORM)
- ✓ XSS prevention (Zod validation)
- ✓ Pagination for scalability
- ✓ Detailed JSDoc comments

## Support & Maintenance

For issues or enhancements:
1. Review the JSDoc comments in the route files
2. Check the Prisma schema for related models
3. Verify authentication middleware configuration
4. Review audit logs for operation history

---

**Last Updated:** April 15, 2024
**Status:** Production Ready
**Lines of Code:** 2,987 (across all 4 route files)
