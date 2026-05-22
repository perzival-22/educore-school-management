/* ============================================================================
   ENUMS & CONSTANTS
   ============================================================================ */

export enum Role {
  SUPER_ADMIN = 'SUPER_ADMIN',
  SCHOOL_ADMIN = 'SCHOOL_ADMIN',
  REGISTRAR = 'REGISTRAR',
  BURSAR = 'BURSAR',
  TEACHER = 'TEACHER',
  HEAD_OF_DEPARTMENT = 'HEAD_OF_DEPARTMENT',
  PARENT = 'PARENT',
}

export enum StudentStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  GRADUATED = 'GRADUATED',
  SUSPENDED = 'SUSPENDED',
  TRANSFERRED = 'TRANSFERRED',
}

export enum TeacherStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ON_LEAVE = 'ON_LEAVE',
  RETIRED = 'RETIRED',
}

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  LATE = 'LATE',
  EXCUSED = 'EXCUSED',
}

export enum GradeScale {
  LETTER = 'LETTER',
  PERCENTAGE = 'PERCENTAGE',
  POINTS = 'POINTS',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  PARTIAL = 'PARTIAL',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
}

export enum ReceiptStatus {
  ISSUED = 'ISSUED',
  VOID = 'VOID',
}

export enum EventStatus {
  PLANNED = 'PLANNED',
  ONGOING = 'ONGOING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum AnnouncementStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

export enum AdmissionStatus {
  PENDING = 'PENDING',
  UNDER_REVIEW = 'UNDER_REVIEW',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  ENROLLED = 'ENROLLED',
}

export enum RiskLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum RiskCategory {
  ACADEMIC = 'ACADEMIC',
  BEHAVIORAL = 'BEHAVIORAL',
  FINANCIAL = 'FINANCIAL',
  ATTENDANCE = 'ATTENDANCE',
  HEALTH = 'HEALTH',
  OTHER = 'OTHER',
}

/* ============================================================================
   USER & AUTHENTICATION
   ============================================================================ */

export interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  role: Role
  schoolId: string
  phoneNumber?: string
  avatar?: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

export interface AuthResponse {
  user: User
  tokens: AuthTokens
}

export interface RefreshAuthResponse {
  accessToken: string
  expiresIn: number
}

export interface LoginRequest {
  email: string
  password: string
  rememberMe?: boolean
}

/* ============================================================================
   STUDENTS & ACADEMICS
   ============================================================================ */

export interface Student {
  id: string
  schoolId: string
  admissionNumber: string
  firstName: string
  lastName: string
  dateOfBirth: string
  gender: Gender
  email: string
  phoneNumber?: string
  parentName: string
  parentEmail: string
  parentPhoneNumber: string
  currentClassId: string
  status: StudentStatus
  enrollmentDate: string
  sports?: string[]
  avatar?: string
  address?: string
  city?: string
  state?: string
  postalCode?: string
  createdAt: string
  updatedAt: string
}

export interface Teacher {
  id: string
  schoolId: string
  employeeId: string
  firstName: string
  lastName: string
  email: string
  phoneNumber?: string
  dateOfBirth?: string
  gender?: Gender
  qualifications?: string[]
  subject?: string
  departmentId?: string
  status: TeacherStatus
  hireDate: string
  avatar?: string
  address?: string
  createdAt: string
  updatedAt: string
}

export interface Class {
  id: string
  schoolId: string
  name: string
  level: string
  classTeacherId?: string
  academicYear: string
  capacity: number
  studentCount: number
  description?: string
  createdAt: string
  updatedAt: string
}

export interface Subject {
  id: string
  schoolId: string
  name: string
  code: string
  description?: string
  departmentId?: string
  createdAt: string
  updatedAt: string
}

export interface ClassSubject {
  id: string
  classId: string
  subjectId: string
  teacherId: string
  academicYear: string
  createdAt: string
  updatedAt: string
}

/* ============================================================================
   ATTENDANCE
   ============================================================================ */

export interface AttendanceRecord {
  id: string
  schoolId: string
  classId: string
  subjectId?: string
  academicYear: string
  term: number
  dateRecorded: string
  recordedBy: string
  createdAt: string
  updatedAt: string
}

export interface AttendanceEntry {
  id: string
  attendanceRecordId: string
  studentId: string
  status: AttendanceStatus
  remarks?: string
  createdAt: string
  updatedAt: string
}

/* ============================================================================
   GRADES
   ============================================================================ */

export interface GradeItem {
  id: string
  schoolId: string
  classId: string
  subjectId: string
  studentId: string
  assessmentName: string
  score: number
  maxScore: number
  gradeScale: GradeScale
  letterGrade?: string
  percentage?: number
  remarks?: string
  academicYear: string
  term: number
  recordedBy: string
  recordedAt: string
  createdAt: string
  updatedAt: string
}

/* ============================================================================
   FINANCE
   ============================================================================ */

export interface FeeAccount {
  id: string
  schoolId: string
  studentId: string
  academicYear: string
  amount: number
  amountPaid: number
  status: PaymentStatus
  dueDate: string
  createdAt: string
  updatedAt: string
}

export interface Payment {
  id: string
  schoolId: string
  feeAccountId: string
  studentId: string
  amount: number
  paymentDate: string
  paymentMethod: string
  reference: string
  status: PaymentStatus
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface Receipt {
  id: string
  schoolId: string
  paymentId: string
  receiptNumber: string
  amount: number
  issuedDate: string
  issuedBy: string
  status: ReceiptStatus
  createdAt: string
  updatedAt: string
}

/* ============================================================================
   EVENTS & ANNOUNCEMENTS
   ============================================================================ */

export interface Event {
  id: string
  schoolId: string
  title: string
  description?: string
  startDate: string
  endDate: string
  location?: string
  category?: string
  status: EventStatus
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface Announcement {
  id: string
  schoolId: string
  title: string
  content: string
  status: AnnouncementStatus
  targetAudience?: Role[]
  createdBy: string
  publishedAt?: string
  expiresAt?: string
  createdAt: string
  updatedAt: string
}

/* ============================================================================
   ADMISSIONS
   ============================================================================ */

export interface Admission {
  id: string
  schoolId: string
  firstName: string
  lastName: string
  email: string
  phoneNumber: string
  dateOfBirth: string
  gender: Gender
  previousSchool?: string
  appliedClass: string
  status: AdmissionStatus
  testScore?: number
  remarks?: string
  parentName: string
  parentEmail: string
  parentPhoneNumber: string
  createdAt: string
  updatedAt: string
  reviewedBy?: string
  reviewedAt?: string
}

/* ============================================================================
   RISK MANAGEMENT
   ============================================================================ */

export interface RiskFlag {
  id: string
  schoolId: string
  studentId: string
  category: RiskCategory
  level: RiskLevel
  description: string
  createdBy: string
  resolvedAt?: string
  createdAt: string
  updatedAt: string
}

export interface Comment {
  id: string
  riskFlagId: string
  authorId: string
  content: string
  createdAt: string
  updatedAt: string
}

/* ============================================================================
   API RESPONSES
   ============================================================================ */

export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
  errors?: Record<string, string[]>
}

export interface PaginationMeta {
  total: number
  page: number
  limit: number
  pages: number
  count: number
  pageSize: number
  hasNext: boolean
  hasPrevious: boolean
  nextPage: number | null
  previousPage: number | null
  nextCursor: string | null
  previousCursor: string | null
}

export interface PaginatedResponse<T> {
  items: T[]
  pagination: PaginationMeta
}

export interface PaginatedApiResponse<T = unknown>
  extends ApiResponse<T[] | Record<string, unknown>> {
  pagination?: Partial<PaginationMeta> & Record<string, unknown>
}

/* ============================================================================
   ERROR HANDLING
   ============================================================================ */

export interface ApiError {
  code: string
  message: string
  statusCode: number
  errors?: Record<string, string[]>
  timestamp: string
}

/* ============================================================================
   DASHBOARD & STATISTICS
   ============================================================================ */

export interface DashboardStats {
  totalStudents: number
  totalTeachers: number
  totalClasses: number
  presentToday: number
  pendingAdmissions: number
  outstandingFees: number
  highRiskStudents: number
  upcomingEvents: number
}

export interface StudentStatistics {
  byStatus: Record<StudentStatus, number>
  byClass: Record<string, number>
  byGender: Record<Gender, number>
}

export interface AttendanceStatistics {
  avgAttendanceRate: number
  attendanceByClass: Record<string, number>
  highAbsenteeStudents: Array<{ studentId: string; absenceCount: number }>
}
