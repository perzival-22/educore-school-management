# EduCore API Reference

## Attendance API

### POST /api/attendance/submit
Submit attendance for a class.

**Authentication:** Required (Bearer token)
**Authorization:** TEACHER, SCHOOL_ADMIN, HEAD_OF_DEPARTMENT

**Request Body:**
```json
{
  "classId": "string",
  "date": "ISO 8601 datetime",
  "entries": [
    {
      "studentId": "string",
      "status": "PRESENT | ABSENT | LATE | EXCUSED",
      "notes": "string (optional)"
    }
  ],
  "override": "boolean (optional, default: false)"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Attendance submitted successfully",
  "data": {
    "recordId": "string",
    "classId": "string",
    "date": "ISO 8601 datetime",
    "entriesCount": "number",
    "submittedAt": "ISO 8601 datetime"
  }
}
```

**Errors:**
- 404: Class not found, No current term found
- 409: Attendance already submitted (use override flag)
- 403: Not assigned to this class

---

### GET /api/attendance/class/:classId
Get attendance records for a class.

**Query Parameters:**
- `page` (number, default: 1)
- `limit` (number, default: 10)
- `startDate` (ISO 8601 datetime, optional)
- `endDate` (ISO 8601 datetime, optional)

**Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "string",
      "classId": "string",
      "date": "ISO 8601 datetime",
      "entries": [
        {
          "id": "string",
          "studentId": "string",
          "student": {
            "id": "string",
            "firstName": "string",
            "lastName": "string",
            "admissionNumber": "string"
          },
          "status": "PRESENT | ABSENT | LATE | EXCUSED",
          "notes": "string | null"
        }
      ],
      "teacher": {
        "id": "string",
        "user": {
          "firstName": "string",
          "lastName": "string"
        }
      }
    }
  ],
  "pagination": {
    "page": "number",
    "limit": "number",
    "total": "number",
    "pages": "number"
  }
}
```

---

### GET /api/attendance/student/:studentId
Get a student's attendance history.

**Query Parameters:**
- `page` (number, default: 1)
- `limit` (number, default: 10)
- `startDate` (ISO 8601 datetime, optional)
- `endDate` (ISO 8601 datetime, optional)

**Response (200):**
```json
{
  "success": true,
  "data": {
    "student": {
      "id": "string",
      "firstName": "string",
      "lastName": "string",
      "admissionNumber": "string"
    },
    "records": [...],
    "stats": {
      "totalPresent": "number",
      "totalAbsent": "number",
      "totalLate": "number",
      "totalExcused": "number",
      "attendanceRate": "string (percentage)"
    }
  },
  "pagination": {...}
}
```

---

### GET /api/attendance/today
Get today's attendance submission status (Admin only).

**Response (200):**
```json
{
  "success": true,
  "data": {
    "date": "YYYY-MM-DD",
    "summary": {
      "totalClasses": "number",
      "submitted": "number",
      "pending": "number",
      "completionRate": "string (percentage)"
    },
    "classes": [
      {
        "classId": "string",
        "className": "string",
        "level": "string",
        "isSubmitted": "boolean"
      }
    ]
  }
}
```

---

### GET /api/attendance/summary
Get attendance summary statistics.

**Query Parameters:**
- `startDate` (ISO 8601 datetime, optional)
- `endDate` (ISO 8601 datetime, optional)

**Response (200):**
```json
{
  "success": true,
  "data": {
    "dateRange": {
      "startDate": "string",
      "endDate": "string"
    },
    "summaries": [
      {
        "classId": "string",
        "className": "string",
        "totalEntries": "number",
        "present": "number",
        "absent": "number",
        "late": "number",
        "excused": "number",
        "presentPercentage": "string",
        "absentPercentage": "string",
        "latePercentage": "string",
        "excusedPercentage": "string"
      }
    ]
  }
}
```

---

## Grades API

### POST /api/grades/entry
Enter or update grades.

**Authentication:** Required
**Authorization:** TEACHER, SCHOOL_ADMIN, HEAD_OF_DEPARTMENT

**Request Body:**
```json
{
  "classId": "string",
  "subjectId": "string",
  "termId": "string",
  "entries": [
    {
      "studentId": "string",
      "assignmentScore": "number 0-100 (optional)",
      "catScore": "number 0-100 (optional)",
      "midtermScore": "number 0-100 (optional)",
      "finalScore": "number 0-100 (optional)",
      "teacherComment": "string (optional)"
    }
  ]
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Grades submitted successfully",
  "data": {
    "classId": "string",
    "subjectId": "string",
    "termId": "string",
    "totalEntries": "number",
    "created": "number",
    "updated": "number"
  }
}
```

---

### GET /api/grades/class/:classId
Get grades for a class.

**Query Parameters:**
- `page` (number, default: 1)
- `limit` (number, default: 10)
- `termId` (string, optional)
- `subjectId` (string, optional)

**Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "string",
      "student": {...},
      "subject": {...},
      "term": {...},
      "assignmentScore": "number | null",
      "catScore": "number | null",
      "midtermScore": "number | null",
      "finalScore": "number | null",
      "totalScore": "number | null",
      "grade": "A | B | C | D | E | null",
      "teacherComment": "string | null"
    }
  ],
  "pagination": {...}
}
```

---

### GET /api/grades/report-card/:studentId/:termId
Generate a student's report card.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "student": {
      "id": "string",
      "firstName": "string",
      "lastName": "string",
      "admissionNumber": "string",
      "class": {...}
    },
    "term": {
      "id": "string",
      "name": "string",
      "academicYear": "string"
    },
    "subjects": [
      {
        "subjectId": "string",
        "subjectName": "string",
        "subjectCode": "string",
        "assignmentScore": "number | null",
        "catScore": "number | null",
        "midtermScore": "number | null",
        "finalScore": "number | null",
        "totalScore": "number | null",
        "grade": "A | B | C | D | E | null",
        "teacherComment": "string | null",
        "teacher": "string | null"
      }
    ],
    "summary": {
      "totalSubjects": "number",
      "averageScore": "string",
      "classRank": "string",
      "allGrades": ["A", "B", ...]
    }
  }
}
```

---

### GET /api/grades/summary
Get class performance summary.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "term": {
      "id": "string",
      "name": "string",
      "academicYear": "string"
    },
    "classSummaries": [
      {
        "classId": "string",
        "className": "string",
        "totalGrades": "number",
        "averageScore": "string",
        "medianScore": "string",
        "highestScore": "number",
        "lowestScore": "number",
        "gradeDistribution": {
          "A": "number",
          "B": "number",
          "C": "number",
          "D": "number",
          "E": "number"
        }
      }
    ]
  }
}
```

---

## Comments API

### GET /api/comments/student/:studentId
Get comments for a student.

**Query Parameters:**
- `page` (number, default: 1)
- `limit` (number, default: 10)
- `type` (ACADEMIC | BEHAVIOR | ATTENDANCE | INTERNAL | PARENT_VISIBLE, optional)
- `termId` (string, optional)
- `visibleToParent` (true | false, optional)

**Response (200):**
```json
{
  "success": true,
  "data": {
    "student": {...},
    "comments": [
      {
        "id": "string",
        "content": "string",
        "type": "ACADEMIC | BEHAVIOR | ATTENDANCE | INTERNAL | PARENT_VISIBLE",
        "isVisibleToParent": "boolean",
        "author": {
          "id": "string",
          "firstName": "string",
          "lastName": "string",
          "role": "string"
        },
        "term": {...},
        "createdAt": "ISO 8601 datetime",
        "updatedAt": "ISO 8601 datetime"
      }
    ]
  },
  "pagination": {...}
}
```

---

### POST /api/comments
Create a comment.

**Request Body:**
```json
{
  "studentId": "string",
  "type": "ACADEMIC | BEHAVIOR | ATTENDANCE | INTERNAL | PARENT_VISIBLE",
  "content": "string (1-2000 chars)",
  "termId": "string",
  "isVisibleToParent": "boolean (optional, default: false)"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Comment created successfully",
  "data": {...}
}
```

---

### PUT /api/comments/:id
Update a comment.

**Request Body:**
```json
{
  "content": "string (1-2000 chars)",
  "isVisibleToParent": "boolean (optional)"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Comment updated successfully",
  "data": {...}
}
```

---

### DELETE /api/comments/:id
Delete a comment.

**Response (200):**
```json
{
  "success": true,
  "message": "Comment deleted successfully"
}
```

---

## Finance API

### GET /api/finance/accounts
List student fee accounts.

**Query Parameters:**
- `page` (number, default: 1)
- `limit` (number, default: 10)
- `classId` (string, optional)
- `status` (PAID | PENDING | OVERDUE, optional)
- `hasArrears` (true | false, optional)

**Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "string",
      "studentId": "string",
      "student": {...},
      "term": {...},
      "academicYear": {...},
      "expectedAmount": "number",
      "discount": "number",
      "paid": "number",
      "balance": "number",
      "status": "PAID | PENDING | PARTIAL"
    }
  ],
  "pagination": {...}
}
```

---

### POST /api/finance/payments
Record a payment.

**Request Body:**
```json
{
  "studentFeeAccountId": "string",
  "amount": "number (positive)",
  "paymentMethod": "CASH | BANK | MOBILE | ADJUSTMENT",
  "reference": "string (optional)",
  "notes": "string (optional)"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Payment recorded successfully",
  "data": {
    "paymentId": "string",
    "receiptNumber": "RCP-YYYY-XXXXX",
    "amount": "number",
    "balance": "number",
    "paidAt": "ISO 8601 datetime"
  }
}
```

---

### GET /api/finance/receipts/:id
Get receipt details.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "id": "string",
    "receiptNumber": "string",
    "issuedAt": "ISO 8601 datetime",
    "issuedBy": "string",
    "payment": {
      "id": "string",
      "amount": "number",
      "paymentMethod": "string",
      "reference": "string | null",
      "paidAt": "ISO 8601 datetime",
      "receivedBy": "string"
    },
    "student": {
      "id": "string",
      "firstName": "string",
      "lastName": "string",
      "admissionNumber": "string"
    }
  }
}
```

---

### GET /api/finance/receipts/:id/pdf
Download receipt as PDF.

**Response:** PDF file with Content-Type: application/pdf

---

### GET /api/finance/summary
Get finance dashboard summary.

**Response (200):**
```json
{
  "success": true,
  "data": {
    "summary": {
      "totalExpected": "number",
      "totalCollected": "number",
      "totalOutstanding": "number",
      "collectionRate": "string (percentage)",
      "accountsCount": "number"
    },
    "recentPayments": [
      {
        "id": "string",
        "studentName": "string",
        "amount": "number",
        "paymentMethod": "string",
        "paidAt": "ISO 8601 datetime"
      }
    ]
  }
}
```

---

### POST /api/finance/fee-structures
Create a fee structure.

**Request Body:**
```json
{
  "termId": "string",
  "academicYearId": "string",
  "feeCategory": "string",
  "amount": "number (positive)",
  "description": "string (optional)"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Fee structure created successfully",
  "data": {
    "id": "string",
    "feeCategory": "string",
    "amount": "number",
    "description": "string | null"
  }
}
```

---

### GET /api/finance/fee-structures
List fee structures.

**Response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "string",
      "feeCategory": "string",
      "amount": "number",
      "description": "string | null",
      "term": {...},
      "academicYear": {...},
      "createdAt": "ISO 8601 datetime"
    }
  ]
}
```

---

### POST /api/finance/accounts/generate
Generate fee accounts for students.

**Request Body:**
```json
{
  "termId": "string",
  "academicYearId": "string",
  "classId": "string (optional)"
}
```

**Response (201):**
```json
{
  "success": true,
  "message": "Fee accounts generated successfully",
  "data": {
    "totalExpected": "number",
    "createdCount": "number",
    "skippedCount": "number"
  }
}
```

---

## Error Responses

All endpoints return standardized error responses:

```json
{
  "success": false,
  "message": "Error description",
  "statusCode": 400
}
```

### Common Status Codes

| Code | Meaning | Common Causes |
|------|---------|---------------|
| 200 | OK | Successful GET request |
| 201 | Created | Successful POST request |
| 400 | Bad Request | Invalid input data |
| 401 | Unauthorized | Missing or invalid token |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource not found |
| 409 | Conflict | Duplicate entry (e.g., attendance) |
| 422 | Unprocessable Entity | Validation error |
| 500 | Internal Server Error | Server error |

---

## Rate Limiting

No explicit rate limiting is implemented. Consider adding in production:

```typescript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});

app.use('/api/', limiter);
```

---

## Pagination Standards

All list endpoints use the following pagination parameters:

- **page** (default: 1) - 1-indexed page number
- **limit** (default: 10) - Items per page

Response includes:
- **page** - Current page
- **limit** - Items per page
- **total** - Total items available
- **pages** - Total number of pages

---

**Last Updated:** April 15, 2024
**API Version:** 1.0
**Status:** Production Ready
