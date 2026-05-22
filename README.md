# EduCore School Management System

An affordable, offline-first school data management platform for schools transitioning from paper-based operations. Built with modern web technologies, designed for low-connectivity environments.

## Features

- **Student Management** — Complete student records with profiles, enrollment, guardians, documents
- **Teacher Management** — Staff profiles, class/subject assignments, department organization
- **Class Management** — Academic year/term structure, class rosters, teacher assignments
- **Attendance (Offline-First)** — Mark attendance offline, auto-sync when online, IndexedDB storage
- **Grades & Report Cards** — Subject-based grading, computed totals, PDF report cards
- **Finance & Fees** — Fee ledger, payment recording, receipt generation, arrears tracking
- **Admissions Pipeline** — Inquiry → Documents → Approved → Enrolled workflow
- **Parent Portal** — Mobile-friendly view of child's attendance, grades, fees, and school news
- **Events & Announcements** — School calendar, news posts, public/internal visibility
- **Student Risk Detection** — Rules-based flagging for absenteeism, overdue fees, falling grades
- **Reporting & Exports** — CSV/PDF exports for attendance, finance, grades, and admissions
- **Role-Based Access Control** — 7 roles with granular permissions
- **PWA Support** — Installable on mobile, works offline for key workflows
- **Audit Logging** — Full trail for sensitive operations (finance, grades, user management)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite |
| Styling | Tailwind CSS |
| State | React Query + Zustand |
| Forms | React Hook Form + Zod |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL 15 |
| ORM | Prisma |
| Auth | JWT (access + refresh tokens) |
| Offline | IndexedDB (idb library) + Service Worker |
| PDF | PDFKit |
| Testing | Vitest |
| Deployment | Docker + Docker Compose |

## Prerequisites

- Node.js 18+
- PostgreSQL 15+ (or use Docker)
- npm or yarn

## Quick Start

### Option 1: Docker (Recommended)

```bash
# Clone the repository
git clone <repo-url>
cd educore-school-management

# Start all services
docker-compose up -d

# Run migrations and seed
docker-compose exec backend npx prisma migrate dev
docker-compose exec backend npx prisma db seed

# Access the app
# Frontend: http://localhost:5173
# Backend API: http://localhost:3001/api
```

### Option 2: Local Development

```bash
# 1. Set up PostgreSQL database
createdb educore_db

# 2. Backend setup
cd backend
cp .env.example .env
# Edit .env with your database credentials
npm install
npx prisma migrate dev --name init
npx prisma db seed
npm run dev

# 3. Frontend setup (in another terminal)
cd frontend
cp .env.example .env
npm install
npm run dev
```

The app will be available at:
- Frontend: http://localhost:5173
- Backend: http://localhost:3001
- API Health: http://localhost:3001/api/health

## Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Super Admin | admin@greenfield.ac.ke | password123 |
| Principal | principal@greenfield.ac.ke | password123 |
| Registrar | registrar@greenfield.ac.ke | password123 |
| Bursar | bursar@greenfield.ac.ke | password123 |
| Teacher | mwangi@greenfield.ac.ke | password123 |
| Teacher | kipchoge@greenfield.ac.ke | password123 |
| Parent | parent1@greenfield.ac.ke | password123 |
| Parent | parent2@greenfield.ac.ke | password123 |

## Project Structure

```
educore-school-management/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # Database schema
│   │   └── seed.ts                # Seed data
│   ├── src/
│   │   ├── config/                # App config, database client
│   │   ├── middleware/            # Auth, validation, error handling
│   │   ├── routes/                # API route handlers
│   │   │   ├── auth.ts            # Authentication endpoints
│   │   │   ├── users.ts           # User management
│   │   │   ├── students.ts        # Student CRUD
│   │   │   ├── teachers.ts        # Teacher management
│   │   │   ├── classes.ts         # Class management
│   │   │   ├── subjects.ts        # Subject management
│   │   │   ├── academic.ts        # Academic years and terms
│   │   │   ├── attendance.ts      # Attendance tracking
│   │   │   ├── grades.ts          # Grade entry and reports
│   │   │   ├── comments.ts        # Student comments
│   │   │   ├── finance.ts         # Fees, payments, receipts
│   │   │   ├── admissions.ts      # Admission pipeline
│   │   │   ├── announcements.ts   # School announcements
│   │   │   ├── events.ts          # School events
│   │   │   ├── risk.ts            # Risk detection
│   │   │   ├── reports.ts         # Data exports and reports
│   │   │   ├── parent.ts          # Parent portal endpoints
│   │   │   └── index.ts           # Route aggregation
│   │   ├── utils/                 # Audit logging, helpers
│   │   ├── types/                 # TypeScript type definitions
│   │   └── index.ts               # Express app entry point
│   ├── Dockerfile
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── public/
│   │   ├── manifest.json          # PWA manifest
│   │   ├── sw.js                  # Service worker
│   │   └── offline.html           # Offline fallback
│   ├── src/
│   │   ├── components/
│   │   │   ├── common/            # Reusable UI components
│   │   │   ├── layout/            # Sidebar, Header, DashboardLayout
│   │   │   └── auth/              # Login, ProtectedRoute
│   │   ├── pages/                 # All page components
│   │   ├── contexts/              # Auth context
│   │   ├── hooks/                 # Custom hooks
│   │   ├── lib/                   # API client, utilities, offline storage
│   │   ├── services/              # API service functions
│   │   ├── stores/                # Zustand stores
│   │   ├── types/                 # Frontend type definitions
│   │   └── App.tsx                # Main app with routing
│   ├── Dockerfile
│   ├── package.json
│   └── .env.example
├── docker-compose.yml
├── .gitignore
└── README.md
```

## API Endpoints Summary

### Authentication
- `POST /api/auth/login` — Login with email/password
- `POST /api/auth/refresh` — Refresh access token
- `POST /api/auth/logout` — Logout
- `POST /api/auth/change-password` — Change password
- `GET /api/auth/me` — Current user profile

### Students
- `GET /api/students` — List students (paginated, searchable)
- `GET /api/students/:id` — Student detail with full profile
- `POST /api/students` — Create student
- `PUT /api/students/:id` — Update student
- `DELETE /api/students/:id` — Delete student
- `POST /api/students/import` — Bulk CSV import
- `GET /api/students/export` — CSV export

### Teachers
- `GET /api/teachers` — List all teachers
- `GET /api/teachers/:id` — Teacher detail
- `POST /api/teachers` — Create teacher
- `PUT /api/teachers/:id` — Update teacher
- `GET /api/teachers/class/:classId` — Teachers of a class

### Classes
- `GET /api/classes` — List all classes
- `GET /api/classes/:id` — Class detail with roster
- `POST /api/classes` — Create class
- `PUT /api/classes/:id` — Update class
- `GET /api/classes/:id/enrollment` — Class enrollment data
- `GET /api/classes/:id/attendance-summary` — Class attendance overview

### Attendance
- `POST /api/attendance/submit` — Submit class attendance
- `GET /api/attendance/class/:classId` — Class attendance records
- `GET /api/attendance/student/:studentId` — Student attendance history
- `GET /api/attendance/today` — Today's completion overview
- `POST /api/attendance/sync` — Sync offline records
- `GET /api/attendance/summary` — School-wide attendance stats

### Grades
- `POST /api/grades/entry` — Enter/update grades
- `GET /api/grades/class/:classId` — Class grades
- `GET /api/grades/student/:studentId` — Student grades
- `GET /api/grades/report-card/:studentId/:termId` — Report card data
- `GET /api/grades/report-card/:studentId/:termId/pdf` — PDF report card

### Comments
- `POST /api/comments` — Add student comment
- `GET /api/comments/student/:studentId` — Student comments
- `PUT /api/comments/:id` — Update comment
- `DELETE /api/comments/:id` — Delete comment

### Finance
- `GET /api/finance/accounts` — Fee accounts list
- `GET /api/finance/accounts/:studentId` — Student fee account
- `POST /api/finance/payments` — Record payment + generate receipt
- `GET /api/finance/receipts/:id` — Receipt detail
- `GET /api/finance/receipts/:id/pdf` — Download receipt PDF
- `GET /api/finance/summary` — Finance dashboard stats
- `GET /api/finance/arrears` — Overdue fees report

### Admissions
- `GET /api/admissions` — List admission applications
- `POST /api/admissions` — Create application
- `PUT /api/admissions/:id` — Update application status
- `GET /api/admissions/:id` — Application detail
- `GET /api/admissions/:id/documents` — Required documents

### Announcements & Events
- `GET /api/announcements` — List announcements
- `POST /api/announcements` — Create announcement
- `GET /api/events` — List events
- `POST /api/events` — Create event
- `PUT /api/events/:id` — Update event
- `DELETE /api/events/:id` — Delete event

### Parent Portal
- `GET /api/parent/children` — Parent's linked children
- `GET /api/parent/children/:id` — Child detail (attendance, grades, fees)
- `GET /api/parent/announcements` — Visible announcements
- `GET /api/parent/events` — Visible events

### Risk Management
- `GET /api/risk/flags` — List risk flags
- `GET /api/risk/students` — Students with active flags
- `POST /api/risk/check/:studentId` — Check student risk status

### Reports
- `GET /api/reports/attendance` — Attendance export
- `GET /api/reports/finance` — Finance export
- `GET /api/reports/admissions` — Admissions export
- `GET /api/reports/grades/:termId` — Grades export

### Academic
- `GET /api/academic-years` — List academic years
- `GET /api/academic-years/:id` — Year detail with terms
- `POST /api/academic-years` — Create academic year
- `POST /api/academic-years/:id/terms` — Create term

### Subjects
- `GET /api/subjects` — List all subjects
- `POST /api/subjects` — Create subject
- `PUT /api/subjects/:id` — Update subject

### Users
- `GET /api/users` — List users
- `POST /api/users` — Create user
- `PUT /api/users/:id` — Update user
- `DELETE /api/users/:id` — Delete user
- `PUT /api/users/:id/role` — Change user role

## Database Schema

The system uses 27 interconnected PostgreSQL tables managed by Prisma ORM:

**Core Tables**
- `School` — School configuration and settings
- `User` — Authentication and user profiles
- `AcademicYear` — School calendar year
- `Term` — Trimester/term within academic year

**Academic Tables**
- `Class` — Classroom with grade/stream
- `Subject` — Curriculum subjects
- `Teacher` — Staff member profiles
- `TeacherAssignment` — Subject/class assignments
- `Enrollment` — Student enrollment in class

**Student Tables**
- `Student` — Student profiles
- `Guardian` — Parent/guardian profiles
- `StudentGuardian` — Many-to-many relationship
- `Document` — Student documents (birth cert, etc.)

**Attendance Tables**
- `AttendanceRecord` — Daily attendance session
- `AttendanceEntry` — Individual student attendance

**Grades Tables**
- `GradeItem` — Grade entry for student/subject
- `Comment` — Teacher comment on student

**Finance Tables**
- `FeeStructure` — Fee configuration
- `StudentFeeAccount` — Student fee ledger
- `Payment` — Payment transaction
- `Receipt` — Receipt for payment

**Communication Tables**
- `Announcement` — School announcements
- `Event` — School calendar events

**Operations Tables**
- `Admission` — Admission application
- `RiskFlag` — Student risk indicators
- `AuditLog` — Audit trail for sensitive operations
- `SyncQueue` — Pending offline sync items

## Offline Support

The attendance module is built offline-first:

1. Teacher opens attendance form for their class
2. If online: submits directly to server
3. If offline: saves to IndexedDB with PENDING status
4. When connectivity returns: auto-syncs pending records
5. UI shows sync status (pending/synced/failed) for each submission
6. Admin dashboard shows count of pending offline submissions

The app is a PWA — installable on Android/Chrome for quick access. Key workflows remain available offline using IndexedDB for local storage.

## Testing

```bash
# Backend tests
cd backend
npm test

# With coverage
npm test -- --coverage

# Frontend tests
cd frontend
npm test

# With coverage
npm test -- --coverage
```

## Development Workflows

### Adding a New Route

1. Create route file in `backend/src/routes/newfeature.ts`
2. Import and mount in `backend/src/routes/index.ts`
3. Add frontend pages in `frontend/src/pages/`
4. Wire route in `frontend/src/App.tsx`

### Database Migrations

```bash
# Create a migration
npx prisma migrate dev --name describe_your_change

# Apply pending migrations
npx prisma migrate deploy

# Reset database (DEV ONLY)
npx prisma migrate reset
```

### Seed Data

```bash
# Run seed script
npx prisma db seed

# Or after fresh migration
npx prisma migrate dev
```

## Architecture Decisions

- **Express over NestJS**: Simpler, lighter, better for an MVP targeting non-enterprise deployments
- **Prisma ORM**: Type-safe database access, excellent migration tooling, readable schema
- **JWT tokens**: Stateless auth suitable for offline-capable clients; refresh tokens for security
- **IndexedDB via idb**: Reliable offline storage with simple async API
- **PDFKit for receipts**: Server-side PDF generation without heavy dependencies
- **Zustand + React Query**: Minimal boilerplate state management; React Query handles server state caching
- **Zod validation**: Shared validation logic between frontend forms and backend endpoints

## Seed Data Summary

The seed script (`backend/prisma/seed.ts`) creates a complete demo environment for "Greenfield Academy":

- 1 school with settings
- 1 academic year (2025) with 3 terms
- 18 users (4 admin/staff + 6 teachers + 8 parents)
- 8 classes (Grade 1-4, streams A and B)
- 8 subjects (Math, English, Science, Kiswahili, Social Studies, Creative Arts, PE, CRE)
- 52 students with guardians
- 10 days of attendance data across 4 classes
- Grade entries for 20+ students
- Fee structures and student accounts
- 25 payments with receipts
- 4 announcements
- 5 events
- 5 admission applications
- 4 risk flags
- Sample comments and audit logs

## Environment Variables

### Backend (.env)

```env
# Server
NODE_ENV=development
PORT=3001

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/educore_db

# JWT
JWT_SECRET=your-super-secret-key-here-change-in-production
JWT_REFRESH_SECRET=your-refresh-secret-here-change-in-production
JWT_EXPIRES_IN=1h
JWT_REFRESH_EXPIRES_IN=7d

# CORS
CORS_ORIGIN=http://localhost:5173

# File Upload
MAX_FILE_SIZE=10485760
UPLOAD_DIR=./uploads

# Email (optional, for notifications)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-email@example.com
SMTP_PASS=your-password
SMTP_FROM=noreply@example.com
```

### Frontend (.env)

```env
VITE_API_BASE_URL=http://localhost:3001/api
VITE_APP_NAME=EduCore
VITE_APP_DESCRIPTION=School Management System
```

## Deployment

### Docker Compose (Development)

```bash
docker-compose up -d
```

### Docker Compose (Production)

1. Update environment variables in `.env`
2. Build images: `docker-compose build`
3. Start services: `docker-compose up -d`

### Manual Deployment

1. Install Node.js 18+
2. Install PostgreSQL 15+
3. Clone repository
4. Setup backend: `cd backend && npm install`
5. Setup frontend: `cd frontend && npm install`
6. Build frontend: `cd frontend && npm run build`
7. Start backend: `cd backend && npm start`
8. Serve frontend from `frontend/dist`

## Troubleshooting

### Port Already in Use
```bash
# Find and kill process on port 3001
lsof -ti:3001 | xargs kill -9

# Or change port in .env
```

### Database Connection Failed
- Verify PostgreSQL is running
- Check DATABASE_URL is correct
- Ensure database exists: `createdb educore_db`

### Seed Data Won't Load
```bash
# Reset and reseed
npx prisma migrate reset --force
npx prisma db seed
```

### Offline Features Not Working
- Ensure service worker is registered (`frontend/public/sw.js`)
- Check browser IndexedDB in DevTools
- Verify HTTPS (required for PWA in production)

## Security Considerations

- All passwords are hashed with bcrypt (salt rounds: 10)
- JWT tokens stored securely (httpOnly cookies where possible)
- SQL injection protected via Prisma ORM
- CORS configured for trusted origins only
- Rate limiting on all public endpoints (100 req/15min per IP)
- Sensitive operations logged via audit trail
- Role-based access control enforced on all endpoints
- HTTPS required for production PWA

## Performance

- React Query caches queries automatically
- Attendance submissions batch-synced to reduce API calls
- Student/class data indexed for fast searches
- Attendance records lazy-loaded by date range
- PDF generation happens server-side to save bandwidth
- Service worker caches static assets and offline pages

## Future Improvements

- SMS/email notification integration (Twilio, SendGrid)
- Online payment gateway (M-Pesa, Stripe, Flutterwave)
- Advanced analytics dashboard with charts
- Biometric attendance hardware integration
- Multi-school/multi-tenant support
- Mobile app (React Native) for parents
- Timetable and lesson planning module
- Library management module
- Transport/bus tracking module
- Parent-teacher chat messaging
- Automated report card PDF emailing
- Advanced search with full-text indexing
- Data backup/restore UI for super admin
- Exam scheduling and hall allocation
- Alumni tracking module
- Learning management system (LMS) integration

## Contributing

1. Create a feature branch: `git checkout -b feature/your-feature`
2. Make changes and commit: `git commit -am 'Add feature'`
3. Push to branch: `git push origin feature/your-feature`
4. Submit pull request

## License

Proprietary - All Rights Reserved

## Support

For issues, questions, or feature requests, please contact the development team.

---

**Last Updated**: 2026-04-15  
**Version**: 1.0.0  
**Status**: In Development
