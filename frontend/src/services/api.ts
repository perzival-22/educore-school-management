import { apiClient } from '@/lib/api'
import { normalizeCollection, normalizePaginatedResponse } from '@/lib/pagination'
import {
  Admission,
  Announcement,
  ApiResponse,
  AttendanceStatus,
  Class,
  DashboardStats,
  Event,
  FeeAccount,
  PaginatedApiResponse,
  PaginatedResponse,
  Payment,
  Receipt,
  RiskFlag,
  Role,
  Student,
  StudentStatus,
  Teacher,
  TeacherStatus,
  User,
} from '@/types'

type ApiPromise<T> = Promise<{ data: ApiResponse<T> }>
type PaginatedApiPromise<T> = Promise<{ data: PaginatedApiResponse<T> }>

interface RawName {
  firstName?: string
  lastName?: string
}

interface RawClassRef {
  id?: string
  name?: string
  level?: string
  stream?: string
}

interface RawStudentRef extends RawName {
  id?: string
  admissionNumber?: string
  currentClass?: RawClassRef
}

interface RawTeacherRef extends RawName {
  id?: string
}

interface RawAcademicYearRef {
  id?: string
  year?: string
  name?: string
}

interface RawTermRef {
  id?: string
  name?: string
}

interface RawStudentListItem {
  id?: string
  admissionNumber?: string
  firstName?: string
  lastName?: string
  gender?: Student['gender']
  dateOfBirth?: string
  enrollmentStatus?: string
  currentClassId?: string
  currentClass?: RawClassRef
  createdAt?: string
}

interface RawTeacherListItem {
  id?: string
  employeeId?: string
  firstName?: string
  lastName?: string
  email?: string
  phoneNumber?: string
  status?: string
  departmentId?: string
  subject?: string
  hireDate?: string
}

interface RawClassListItem {
  id?: string
  name?: string
  level?: string
  academicYear?: string | RawAcademicYearRef
  classTeacherId?: string
  classTeacher?: RawTeacherRef
  capacity?: number
  studentCount?: number
  description?: string
}

interface RawEnrollmentItem {
  id?: string
  student?: RawStudentListItem
}

interface RawAttendanceTodayData {
  date?: string
  summary?: {
    totalClasses?: number
    submitted?: number
    pending?: number
    completionRate?: number | string
  }
  classes?: Array<{
    classId?: string
    className?: string
    level?: string
    isSubmitted?: boolean
  }>
}

interface RawStudentAttendanceItem {
  id?: string
  status?: AttendanceStatus
  date?: string
  notes?: string
  remarks?: string
  createdAt?: string
  attendanceRecord?: {
    id?: string
    date?: string
    class?: {
      name?: string
    }
  }
}

interface RawClassAttendanceItem {
  id?: string
  date?: string
  createdAt?: string
  teacher?: {
    id?: string
    user?: RawName
  }
  recordedBy?: string
  entries?: Array<{
    id?: string
    status?: AttendanceStatus
    remarks?: string
    student?: RawStudentRef
  }>
}

interface RawGradeItem {
  id?: string
  assessmentName?: string
  score?: number
  maxScore?: number
  percentage?: number
  letterGrade?: string
  recordedAt?: string
  createdAt?: string
  assignmentScore?: number
  catScore?: number
  midtermScore?: number
  finalScore?: number
  totalScore?: number
  grade?: string
  subject?: {
    id?: string
    name?: string
    code?: string
  }
  term?: RawTermRef
  class?: RawClassRef
  student?: RawStudentRef
}

interface RawCommentItem {
  id?: string
  content?: string
  createdAt?: string
  type?: string
  isVisibleToParent?: boolean
  authorId?: string
  author?: RawName & {
    id?: string
    role?: Role
  }
}

interface RawFinanceAccountItem {
  id?: string
  studentId?: string
  student?: RawStudentRef
  term?: RawTermRef
  academicYear?: RawAcademicYearRef | string
  expectedAmount?: number
  amount?: number
  paid?: number
  amountPaid?: number
  discount?: number
  balance?: number
  status?: string
}

interface RawFinanceStudentDetail {
  student?: RawStudentRef & {
    class?: RawClassRef
  }
  accounts?: RawFinanceAccountItem[]
}

interface RawPaymentItem {
  id?: string
  student?: RawStudentRef
  amount?: number
  paymentMethod?: string
  reference?: string
  status?: string
  paidAt?: string
  paymentDate?: string
  receipt?: {
    id?: string
    receiptNumber?: string
  } | null
}

interface RawRiskFlagItem {
  id?: string
  schoolId?: string
  studentId?: string
  category?: RiskFlag['category']
  level?: RiskFlag['level']
  severity?: RiskFlag['level']
  description?: string
  reason?: string
  createdBy?: string
  resolvedAt?: string
  createdAt?: string
  updatedAt?: string
  student?: RawStudentRef
}

interface RawParentChildItem {
  id?: string
  firstName?: string
  lastName?: string
  admissionNumber?: string
  gender?: Student['gender']
  dateOfBirth?: string
  sports?: string[]
  enrollmentDate?: string
  enrollmentStatus?: string
  currentClassId?: string
  currentClass?: RawClassRef
  guardians?: RawGuardianItem[]
  currentEnrollment?: {
    id?: string
    enrolledAt?: string
    status?: string
    class?: RawClassRef
    academicYear?: RawAcademicYearRef
  }
}

interface RawGuardianItem extends RawName {
  id?: string
  relationship?: string
  phone?: string
  email?: string
  address?: string
  isPrimary?: boolean
}

interface RawParentTermItem extends RawTermRef {
  startDate?: string
  endDate?: string
  isCurrent?: boolean
  academicYear?: RawAcademicYearRef
}

interface RawParentChildDetail {
  student?: RawParentChildItem
  selectedTerm?: RawParentTermItem | null
  availableTerms?: RawParentTermItem[]
  attendanceSummary?: {
    total?: number
    totalDays?: number
    present?: number
    absent?: number
    late?: number
    excused?: number
    attendancePercentage?: number
  }
  recentGrades?: RawGradeItem[]
  feeBalance?: {
    balance?: number
    expectedAmount?: number
    totalPaid?: number
  }
  feeAccounts?: RawFinanceAccountItem[]
  recentComments?: RawCommentItem[]
  upcomingEvents?: Event[]
}

export interface StudentListItem {
  id: string
  admissionNumber: string
  firstName: string
  lastName: string
  gender?: Student['gender']
  dateOfBirth?: string
  status: StudentStatus
  currentClassId: string
  currentClassName?: string
  createdAt?: string
}

export interface TeacherListItem {
  id: string
  employeeId: string
  firstName: string
  lastName: string
  email: string
  phoneNumber?: string
  status: TeacherStatus
  departmentId?: string
  subject?: string
  hireDate?: string
}

export interface ClassListItem {
  id: string
  name: string
  level: string
  academicYear: string
  classTeacherId?: string
  classTeacherName?: string
  capacity?: number
  studentCount: number
  description?: string
}

export interface AttendanceTodayClassStatus {
  classId: string
  className: string
  level?: string
  isSubmitted: boolean
}

export interface AttendanceTodayData {
  date: string
  summary: {
    totalClasses: number
    submitted: number
    pending: number
    completionRate: number
  }
  classes: AttendanceTodayClassStatus[]
}

export interface StudentAttendanceItem {
  id: string
  status: AttendanceStatus
  remarks?: string
  createdAt: string
  dateRecorded?: string
  className?: string
}

export interface ClassAttendanceItem {
  id: string
  dateRecorded: string
  recordedBy: string
  entriesCount: number
}

export interface GradeRecordItem {
  id: string
  assessmentName: string
  score: number
  maxScore: number
  percentage?: number
  letterGrade?: string
  recordedAt: string
  assignmentScore?: number
  catScore?: number
  midtermScore?: number
  finalScore?: number
  totalScore?: number
  grade?: string
  subjectName?: string
  termName?: string
  className?: string
  studentName?: string
}

export interface StudentCommentItem {
  id: string
  authorId: string
  authorName?: string
  content: string
  createdAt: string
  type?: string
  isVisibleToParent?: boolean
}

export interface FinanceAccountItem {
  id: string
  studentId: string
  studentName: string
  className: string
  amount: number
  amountPaid: number
  balance: number
  discount: number
  status: string
  academicYear?: string
  termName?: string
}

export interface StudentFinanceDetail {
  studentName: string
  className: string
  accounts: FinanceAccountItem[]
}

export interface PaymentItem {
  id: string
  amount: number
  paymentMethod: string
  reference: string
  status: string
  paymentDate: string
  studentId?: string
  studentName: string
  receiptNumber?: string
}

export interface RiskFlagItem extends RiskFlag {
  studentName?: string
  className?: string
  isReviewed?: boolean
}

export interface ParentChildItem {
  id: string
  firstName: string
  lastName: string
  admissionNumber: string
  currentClassName?: string
  status: StudentStatus
}

export interface ParentGuardianItem {
  id: string
  firstName: string
  lastName: string
  relationship: string
  phone: string
  email: string
  address?: string
  isPrimary: boolean
}

export interface ParentTermItem {
  id: string
  name: string
  startDate?: string
  endDate?: string
  isCurrent: boolean
  academicYearName?: string
}

export interface ParentChildDetail {
  student: {
    id: string
    firstName: string
    lastName: string
    admissionNumber: string
    gender?: Student['gender']
    dateOfBirth?: string
    currentClassId?: string
    currentClassName?: string
    classLevel?: string
    classStream?: string
    classTeacherName?: string
    enrollmentDate?: string
    sports: string[]
    guardians: ParentGuardianItem[]
    status: StudentStatus
  }
  selectedTerm?: ParentTermItem | null
  availableTerms: ParentTermItem[]
  attendanceSummary: {
    total: number
    present: number
    absent: number
    late: number
    excused: number
    attendancePercentage: number
  }
  recentGrades: GradeRecordItem[]
  feeBalance: {
    balance: number
    expectedAmount: number
    totalPaid: number
  }
  feeAccounts: FinanceAccountItem[]
  recentComments: StudentCommentItem[]
  upcomingEvents: Event[]
}

export interface AcademicYear {
  id: string
  year: string
}

export interface Term {
  id: string
  number?: number
  name?: string
  startDate?: string
  endDate?: string
}

const unwrapData = <T>(response: ApiResponse<T>): T => response.data

const fetchData = async <T>(request: ApiPromise<T>): Promise<T> => {
  const response = await request
  return unwrapData(response.data)
}

const fetchPage = async <T>(
  request: PaginatedApiPromise<T>,
  collectionKeys?: string[]
): Promise<PaginatedResponse<T>> => {
  const response = await request
  return normalizePaginatedResponse(response.data, { collectionKeys })
}

const mapPage = <TInput, TOutput>(
  page: PaginatedResponse<TInput>,
  mapper: (item: TInput) => TOutput
): PaginatedResponse<TOutput> => ({
  items: page.items.map(mapper),
  pagination: page.pagination,
})

function getFullName(value: RawName | RawStudentRef | RawTeacherRef | undefined): string {
  if (!value) {
    return ''
  }

  return [value.firstName, value.lastName].filter(Boolean).join(' ').trim()
}

function normalizeStudentStatus(value: string | undefined): StudentStatus {
  switch (value) {
    case StudentStatus.INACTIVE:
      return StudentStatus.INACTIVE
    case StudentStatus.GRADUATED:
      return StudentStatus.GRADUATED
    case StudentStatus.SUSPENDED:
      return StudentStatus.SUSPENDED
    case StudentStatus.TRANSFERRED:
      return StudentStatus.TRANSFERRED
    default:
      return StudentStatus.ACTIVE
  }
}

function normalizeTeacherStatus(value: string | undefined): TeacherStatus {
  switch (value) {
    case TeacherStatus.INACTIVE:
      return TeacherStatus.INACTIVE
    case TeacherStatus.ON_LEAVE:
      return TeacherStatus.ON_LEAVE
    case TeacherStatus.RETIRED:
      return TeacherStatus.RETIRED
    default:
      return TeacherStatus.ACTIVE
  }
}

function normalizeStudentListItem(raw: RawStudentListItem): StudentListItem {
  return {
    id: raw.id ?? '',
    admissionNumber: raw.admissionNumber ?? '',
    firstName: raw.firstName ?? '',
    lastName: raw.lastName ?? '',
    gender: raw.gender,
    dateOfBirth: raw.dateOfBirth,
    status: normalizeStudentStatus(raw.enrollmentStatus),
    currentClassId: raw.currentClassId ?? raw.currentClass?.id ?? '',
    currentClassName: raw.currentClass?.name,
    createdAt: raw.createdAt,
  }
}

function normalizeTeacherListItem(raw: RawTeacherListItem): TeacherListItem {
  return {
    id: raw.id ?? '',
    employeeId: raw.employeeId ?? '',
    firstName: raw.firstName ?? '',
    lastName: raw.lastName ?? '',
    email: raw.email ?? '',
    phoneNumber: raw.phoneNumber,
    status: normalizeTeacherStatus(raw.status),
    departmentId: raw.departmentId,
    subject: raw.subject,
    hireDate: raw.hireDate,
  }
}

function normalizeClassListItem(raw: RawClassListItem): ClassListItem {
  const classTeacherName = getFullName(raw.classTeacher)
  const academicYear =
    typeof raw.academicYear === 'string'
      ? raw.academicYear
      : raw.academicYear?.year ?? raw.academicYear?.name ?? ''

  return {
    id: raw.id ?? '',
    name: raw.name ?? '',
    level: raw.level ?? '',
    academicYear,
    classTeacherId: raw.classTeacherId ?? raw.classTeacher?.id,
    classTeacherName: classTeacherName || undefined,
    capacity: raw.capacity,
    studentCount: raw.studentCount ?? 0,
    description: raw.description,
  }
}

function normalizeClassStudent(raw: RawEnrollmentItem): StudentListItem {
  return normalizeStudentListItem(raw.student ?? {})
}

function normalizeAttendanceTodayData(raw: RawAttendanceTodayData): AttendanceTodayData {
  const classes = Array.isArray(raw.classes)
    ? raw.classes.map((item) => ({
        classId: item.classId ?? '',
        className: item.className ?? '',
        level: item.level,
        isSubmitted: Boolean(item.isSubmitted),
      }))
    : []

  return {
    date: raw.date ?? '',
    summary: {
      totalClasses: raw.summary?.totalClasses ?? classes.length,
      submitted: raw.summary?.submitted ?? classes.filter((item) => item.isSubmitted).length,
      pending: raw.summary?.pending ?? classes.filter((item) => !item.isSubmitted).length,
      completionRate: Number(raw.summary?.completionRate ?? 0),
    },
    classes,
  }
}

function normalizeStudentAttendanceItem(raw: RawStudentAttendanceItem): StudentAttendanceItem {
  return {
    id: raw.id ?? '',
    status: raw.status ?? AttendanceStatus.PRESENT,
    remarks: raw.remarks ?? raw.notes,
    createdAt: raw.createdAt ?? raw.date ?? raw.attendanceRecord?.date ?? '',
    dateRecorded: raw.date ?? raw.attendanceRecord?.date,
    className: raw.attendanceRecord?.class?.name,
  }
}

function normalizeClassAttendanceItem(raw: RawClassAttendanceItem): ClassAttendanceItem {
  const teacherName = getFullName(raw.teacher?.user)

  return {
    id: raw.id ?? '',
    dateRecorded: raw.date ?? raw.createdAt ?? '',
    recordedBy: raw.recordedBy ?? (teacherName || '-'),
    entriesCount: raw.entries?.length ?? 0,
  }
}

function normalizeGradeRecord(raw: RawGradeItem): GradeRecordItem {
  const percentage =
    raw.percentage ??
    raw.totalScore ??
    (typeof raw.score === 'number' && typeof raw.maxScore === 'number' && raw.maxScore > 0
      ? Number(((raw.score / raw.maxScore) * 100).toFixed(2))
      : undefined)
  const totalScore =
    raw.totalScore ??
    (raw.assignmentScore ?? 0) +
      (raw.catScore ?? 0) +
      (raw.midtermScore ?? 0) +
      (raw.finalScore ?? 0)

  return {
    id: raw.id ?? '',
    assessmentName: raw.assessmentName ?? raw.subject?.name ?? 'Assessment',
    score: raw.score ?? raw.totalScore ?? 0,
    maxScore: raw.maxScore ?? 100,
    percentage,
    letterGrade: raw.letterGrade ?? raw.grade,
    recordedAt: raw.recordedAt ?? raw.createdAt ?? '',
    assignmentScore: raw.assignmentScore,
    catScore: raw.catScore,
    midtermScore: raw.midtermScore,
    finalScore: raw.finalScore,
    totalScore,
    grade: raw.grade ?? raw.letterGrade,
    subjectName: raw.subject?.name,
    termName: raw.term?.name,
    className: raw.class?.name,
    studentName: getFullName(raw.student),
  }
}

function normalizeCommentItem(raw: RawCommentItem): StudentCommentItem {
  return {
    id: raw.id ?? '',
    authorId: raw.authorId ?? raw.author?.id ?? '',
    authorName: getFullName(raw.author) || undefined,
    content: raw.content ?? '',
    createdAt: raw.createdAt ?? '',
    type: raw.type,
    isVisibleToParent: raw.isVisibleToParent,
  }
}

function normalizeFinanceAccount(raw: RawFinanceAccountItem): FinanceAccountItem {
  const amount = raw.amount ?? raw.expectedAmount ?? 0
  const amountPaid = raw.amountPaid ?? raw.paid ?? 0

  return {
    id: raw.id ?? '',
    studentId: raw.studentId ?? '',
    studentName: getFullName(raw.student) || 'Unknown Student',
    className: raw.student?.currentClass?.name ?? '',
    amount,
    amountPaid,
    balance: raw.balance ?? Math.max(0, amount - amountPaid),
    discount: raw.discount ?? 0,
    status: raw.status ?? 'PENDING',
    academicYear:
      typeof raw.academicYear === 'string'
        ? raw.academicYear
        : raw.academicYear?.year ?? raw.academicYear?.name,
    termName: raw.term?.name,
  }
}

function normalizePayment(raw: RawPaymentItem): PaymentItem {
  return {
    id: raw.id ?? '',
    amount: raw.amount ?? 0,
    paymentMethod: raw.paymentMethod ?? '',
    reference: raw.reference ?? '',
    status: raw.status ?? 'PAID',
    paymentDate: raw.paidAt ?? raw.paymentDate ?? '',
    studentId: raw.student?.id,
    studentName: getFullName(raw.student) || 'Unknown Student',
    receiptNumber: raw.receipt?.receiptNumber ?? undefined,
  }
}

function normalizeRiskFlag(raw: RawRiskFlagItem): RiskFlagItem {
  const level = raw.level ?? raw.severity

  return {
    id: raw.id ?? '',
    schoolId: raw.schoolId ?? '',
    studentId: raw.studentId ?? raw.student?.id ?? '',
    category: raw.category ?? RiskFlagCategoryFallback,
    level: level ?? RiskLevelFallback,
    description: raw.description ?? raw.reason ?? '',
    createdBy: raw.createdBy ?? '',
    resolvedAt: raw.resolvedAt,
    createdAt: raw.createdAt ?? '',
    updatedAt: raw.updatedAt ?? raw.createdAt ?? '',
    studentName: getFullName(raw.student) || undefined,
    className: raw.student?.currentClass?.name,
    isReviewed: Boolean(raw.resolvedAt),
  }
}

const RiskFlagCategoryFallback = 'OTHER' as RiskFlag['category']
const RiskLevelFallback = 'LOW' as RiskFlag['level']

function normalizeParentChild(raw: RawParentChildItem): ParentChildItem {
  return {
    id: raw.id ?? '',
    firstName: raw.firstName ?? '',
    lastName: raw.lastName ?? '',
    admissionNumber: raw.admissionNumber ?? '',
    currentClassName: raw.currentClass?.name,
    status: normalizeStudentStatus(raw.enrollmentStatus),
  }
}

function normalizeParentTerm(raw: RawParentTermItem): ParentTermItem {
  return {
    id: raw.id ?? '',
    name: raw.name ?? '',
    startDate: raw.startDate,
    endDate: raw.endDate,
    isCurrent: Boolean(raw.isCurrent),
    academicYearName: raw.academicYear?.name ?? raw.academicYear?.year,
  }
}

function normalizeParentChildDetail(raw: RawParentChildDetail): ParentChildDetail {
  const currentClass = raw.student?.currentClass
  const classTeacher = currentClass && 'classTeacher' in currentClass
    ? (currentClass as RawClassRef & { classTeacher?: { user?: RawName } }).classTeacher
    : undefined
  const totalAttendance = raw.attendanceSummary?.total ?? raw.attendanceSummary?.totalDays ?? 0

  return {
    student: {
      id: raw.student?.id ?? '',
      firstName: raw.student?.firstName ?? '',
      lastName: raw.student?.lastName ?? '',
      admissionNumber: raw.student?.admissionNumber ?? '',
      gender: raw.student?.gender,
      dateOfBirth: raw.student?.dateOfBirth,
      currentClassId: raw.student?.currentClassId ?? currentClass?.id,
      currentClassName: currentClass?.name,
      classLevel: currentClass?.level,
      classStream: currentClass?.stream,
      classTeacherName: getFullName(classTeacher?.user) || undefined,
      enrollmentDate: raw.student?.enrollmentDate ?? raw.student?.currentEnrollment?.enrolledAt,
      sports: raw.student?.sports ?? [],
      guardians: Array.isArray(raw.student?.guardians)
        ? raw.student.guardians.map((guardian) => ({
            id: guardian.id ?? '',
            firstName: guardian.firstName ?? '',
            lastName: guardian.lastName ?? '',
            relationship: guardian.relationship ?? '',
            phone: guardian.phone ?? '',
            email: guardian.email ?? '',
            address: guardian.address,
            isPrimary: Boolean(guardian.isPrimary),
          }))
        : [],
      status: normalizeStudentStatus(raw.student?.enrollmentStatus),
    },
    selectedTerm: raw.selectedTerm ? normalizeParentTerm(raw.selectedTerm) : null,
    availableTerms: Array.isArray(raw.availableTerms)
      ? raw.availableTerms.map(normalizeParentTerm)
      : [],
    attendanceSummary: {
      total: totalAttendance,
      present: raw.attendanceSummary?.present ?? 0,
      absent: raw.attendanceSummary?.absent ?? 0,
      late: raw.attendanceSummary?.late ?? 0,
      excused: raw.attendanceSummary?.excused ?? 0,
      attendancePercentage: raw.attendanceSummary?.attendancePercentage ?? 0,
    },
    recentGrades: Array.isArray(raw.recentGrades)
      ? raw.recentGrades.map(normalizeGradeRecord)
      : [],
    feeBalance: {
      balance: raw.feeBalance?.balance ?? 0,
      expectedAmount: raw.feeBalance?.expectedAmount ?? 0,
      totalPaid: raw.feeBalance?.totalPaid ?? 0,
    },
    feeAccounts: Array.isArray(raw.feeAccounts)
      ? raw.feeAccounts.map(normalizeFinanceAccount)
      : [],
    recentComments: Array.isArray(raw.recentComments)
      ? raw.recentComments.map(normalizeCommentItem)
      : [],
    upcomingEvents: raw.upcomingEvents ?? [],
  }
}

/**
 * Dashboard API
 */
export const dashboardApi = {
  getStats: () => fetchData(apiClient.get<ApiResponse<DashboardStats>>('/dashboard/stats')),
}

/**
 * Students API
 */
export interface GetStudentsParams {
  page?: number
  limit?: number
  search?: string
  classId?: string
  status?: string
  gender?: string
}

export const studentsApi = {
  getStudents: async (params?: GetStudentsParams) =>
    mapPage(
      await fetchPage<RawStudentListItem>(
        apiClient.get<PaginatedApiResponse<RawStudentListItem>>('/students', { params })
      ),
      normalizeStudentListItem
    ),
  getStudent: (id: string) =>
    fetchData(apiClient.get<ApiResponse<Student>>(`/students/${id}`)),
  createStudent: (data: Partial<Student>) =>
    fetchData(apiClient.post<ApiResponse<Student>>('/students', data)),
  updateStudent: (id: string, data: Partial<Student>) =>
    fetchData(apiClient.put<ApiResponse<Student>>(`/students/${id}`, data)),
  getStudentAttendance: async (id: string, params?: Record<string, unknown>) =>
    mapPage(
      await fetchPage<RawStudentAttendanceItem>(
        apiClient.get<PaginatedApiResponse<RawStudentAttendanceItem>>(`/students/${id}/attendance`, {
          params,
        })
      ),
      normalizeStudentAttendanceItem
    ),
  getStudentGrades: async (id: string, params?: Record<string, unknown>) =>
    mapPage(
      await fetchPage<RawGradeItem>(
        apiClient.get<PaginatedApiResponse<RawGradeItem>>(`/grades/student/${id}`, {
          params,
        }),
        ['grades']
      ),
      normalizeGradeRecord
    ),
  getStudentFees: async (id: string) => {
    const accounts = await fetchData<RawFinanceAccountItem[]>(
      apiClient.get<ApiResponse<RawFinanceAccountItem[]>>(`/students/${id}/fees`)
    )

    return accounts.map(normalizeFinanceAccount)
  },
  getStudentComments: async (id: string, params?: Record<string, unknown>) =>
    mapPage(
      await fetchPage<RawCommentItem>(
        apiClient.get<PaginatedApiResponse<RawCommentItem>>(`/comments/student/${id}`, {
          params,
        }),
        ['comments']
      ),
      normalizeCommentItem
    ),
}

/**
 * Teachers API
 */
export interface GetTeachersParams {
  page?: number
  limit?: number
  search?: string
  status?: string
}

export const teachersApi = {
  getTeachers: async (params?: GetTeachersParams) =>
    mapPage(
      await fetchPage<RawTeacherListItem>(
        apiClient.get<PaginatedApiResponse<RawTeacherListItem>>('/teachers', { params })
      ),
      normalizeTeacherListItem
    ),
  getTeacher: (id: string) =>
    fetchData(apiClient.get<ApiResponse<Teacher>>(`/teachers/${id}`)),
  createTeacher: (data: Partial<Teacher>) =>
    fetchData(apiClient.post<ApiResponse<Teacher>>('/teachers', data)),
  updateTeacher: (id: string, data: Partial<Teacher>) =>
    fetchData(apiClient.put<ApiResponse<Teacher>>(`/teachers/${id}`, data)),
}

/**
 * Classes API
 */
export interface GetClassesParams {
  page?: number
  limit?: number
  search?: string
  academicYear?: string
}

export const classesApi = {
  getClasses: async (params?: GetClassesParams) =>
    mapPage(
      await fetchPage<RawClassListItem>(
        apiClient.get<PaginatedApiResponse<RawClassListItem>>('/classes', { params })
      ),
      normalizeClassListItem
    ),
  getClass: (id: string) =>
    fetchData(apiClient.get<ApiResponse<Class>>(`/classes/${id}`)),
  createClass: (data: Partial<Class>) =>
    fetchData(apiClient.post<ApiResponse<Class>>('/classes', data)),
  updateClass: (id: string, data: Partial<Class>) =>
    fetchData(apiClient.put<ApiResponse<Class>>(`/classes/${id}`, data)),
  getClassStudents: async (id: string, params?: Record<string, unknown>) =>
    mapPage(
      await fetchPage<RawEnrollmentItem>(
        apiClient.get<PaginatedApiResponse<RawEnrollmentItem>>(`/classes/${id}/students`, {
          params,
        })
      ),
      normalizeClassStudent
    ),
}

/**
 * Attendance API
 */
export interface SubmitAttendanceData {
  classId: string
  date: string
  entries: Array<{
    studentId: string
    status: string
    remarks?: string
  }>
}

export const attendanceApi = {
  submitAttendance: (data: SubmitAttendanceData) =>
    fetchData(apiClient.post<ApiResponse<Record<string, unknown>>>('/attendance/submit', data)),
  getClassAttendance: async (classId: string, params?: Record<string, unknown>) =>
    mapPage(
      await fetchPage<RawClassAttendanceItem>(
        apiClient.get<PaginatedApiResponse<RawClassAttendanceItem>>(`/attendance/class/${classId}`, {
          params,
        })
      ),
      normalizeClassAttendanceItem
    ),
  getTodayAttendance: async () =>
    normalizeAttendanceTodayData(
      await fetchData<RawAttendanceTodayData>(
        apiClient.get<ApiResponse<RawAttendanceTodayData>>('/attendance/today')
      )
    ),
  syncAttendance: (data: Record<string, unknown>) =>
    fetchData(apiClient.post<ApiResponse<Record<string, unknown>>>('/attendance/sync', data)),
}

/**
 * Grades API
 */
export interface SubmitGradesData {
  classId: string
  subjectId: string
  entries: Array<{
    studentId: string
    score: number
    maxScore: number
  }>
}

export const gradesApi = {
  submitGrades: (data: SubmitGradesData) =>
    fetchData(apiClient.post<ApiResponse<Record<string, unknown>>>('/grades/submit', data)),
  getClassGrades: async (classId: string, params?: Record<string, unknown>) =>
    mapPage(
      await fetchPage<RawGradeItem>(
        apiClient.get<PaginatedApiResponse<RawGradeItem>>(`/grades/class/${classId}`, {
          params,
        })
      ),
      normalizeGradeRecord
    ),
  getReportCard: (studentId: string, termId: string) =>
    fetchData(
      apiClient.get<ApiResponse<Record<string, unknown>>>(`/grades/report-card/${studentId}/${termId}`)
    ),
}

/**
 * Finance API
 */
export interface RecordPaymentData {
  studentFeeAccountId: string
  amount: number
  paymentMethod: string
  reference: string
  notes?: string
}

export interface GetPaymentsParams {
  page?: number
  limit?: number
  studentId?: string
  status?: string
  startDate?: string
  endDate?: string
}

export const financeApi = {
  getAccounts: async (params?: Record<string, unknown>) =>
    mapPage(
      await fetchPage<RawFinanceAccountItem>(
        apiClient.get<PaginatedApiResponse<RawFinanceAccountItem>>('/finance/accounts', { params })
      ),
      normalizeFinanceAccount
    ),
  getStudentFees: async (studentId: string) => {
    const detail = await fetchData<RawFinanceStudentDetail>(
      apiClient.get<ApiResponse<RawFinanceStudentDetail>>(`/finance/accounts/${studentId}`)
    )

    return {
      studentName: getFullName(detail.student) || 'Unknown Student',
      className: detail.student?.class?.name ?? '',
      accounts: Array.isArray(detail.accounts)
        ? detail.accounts.map(normalizeFinanceAccount)
        : [],
    }
  },
  recordPayment: (data: RecordPaymentData) =>
    fetchData(apiClient.post<ApiResponse<Payment>>('/finance/payments', data)),
  getPayments: async (params?: GetPaymentsParams) =>
    mapPage(
      await fetchPage<RawPaymentItem>(
        apiClient.get<PaginatedApiResponse<RawPaymentItem>>('/finance/payments', { params })
      ),
      normalizePayment
    ),
  getReceipt: (id: string) =>
    fetchData(apiClient.get<ApiResponse<Receipt>>(`/finance/receipts/${id}`)),
}

/**
 * Admissions API
 */
export interface GetAdmissionsParams {
  page?: number
  limit?: number
  status?: string
  search?: string
}

export const admissionsApi = {
  getAdmissions: (params?: GetAdmissionsParams) =>
    fetchPage<Admission>(
      apiClient.get<PaginatedApiResponse<Admission>>('/admissions', { params }),
      ['admissions']
    ),
  createAdmission: (data: Partial<Admission>) =>
    fetchData(apiClient.post<ApiResponse<Admission>>('/admissions', data)),
  updateAdmission: (id: string, data: Partial<Admission>) =>
    fetchData(apiClient.put<ApiResponse<Admission>>(`/admissions/${id}`, data)),
  enrollAdmission: (id: string, data: Record<string, unknown>) =>
    fetchData(apiClient.post<ApiResponse<Student>>(`/admissions/${id}/enroll`, data)),
}

/**
 * Events API
 */
export interface GetEventsParams {
  page?: number
  limit?: number
  status?: string
  startDate?: string
  endDate?: string
}

export const eventsApi = {
  getEvents: (params?: GetEventsParams) =>
    fetchPage<Event>(
      apiClient.get<PaginatedApiResponse<Event>>('/events', { params }),
      ['events']
    ),
  createEvent: (data: Partial<Event>) =>
    fetchData(apiClient.post<ApiResponse<Event>>('/events', data)),
}

/**
 * Announcements API
 */
export interface GetAnnouncementsParams {
  page?: number
  limit?: number
  status?: string
}

export const announcementsApi = {
  getAnnouncements: (params?: GetAnnouncementsParams) =>
    fetchPage<Announcement>(
      apiClient.get<PaginatedApiResponse<Announcement>>('/announcements', { params }),
      ['announcements']
    ),
  createAnnouncement: (data: Partial<Announcement>) =>
    fetchData(apiClient.post<ApiResponse<Announcement>>('/announcements', data)),
}

/**
 * Risk Management API
 */
export interface GetRiskFlagsParams {
  page?: number
  limit?: number
  level?: string
  category?: string
  studentId?: string
  resolved?: boolean
}

export interface ReviewRiskFlagData {
  resolvedAt?: string
  remarks?: string
}

export const riskApi = {
  getRiskFlags: async (params?: GetRiskFlagsParams) =>
    mapPage(
      await fetchPage<RawRiskFlagItem>(
        apiClient.get<PaginatedApiResponse<RawRiskFlagItem>>('/risk/flags', { params }),
        ['flags']
      ),
      normalizeRiskFlag
    ),
  evaluateRisk: () =>
    fetchData(apiClient.post<ApiResponse<Record<string, unknown>>>('/risk/evaluate', {})),
  reviewRiskFlag: (id: string, data: ReviewRiskFlagData) =>
    fetchData(apiClient.put<ApiResponse<RiskFlag>>(`/risk/flags/${id}/review`, data)),
}

/**
 * Reports API
 */
export interface GetReportsParams {
  startDate?: string
  endDate?: string
  classId?: string
  studentId?: string
  term?: string | number
}

export const reportsApi = {
  getAttendanceReport: (params?: GetReportsParams) =>
    fetchData(apiClient.get<ApiResponse<Record<string, unknown>>>('/reports/attendance', { params })),
  getFinanceReport: (params?: GetReportsParams) =>
    fetchData(apiClient.get<ApiResponse<Record<string, unknown>>>('/reports/finance', { params })),
  getGradesReport: (params?: GetReportsParams) =>
    fetchData(apiClient.get<ApiResponse<Record<string, unknown>>>('/reports/grades', { params })),
  exportCSV: (type: string, params?: Record<string, unknown>) =>
    apiClient.get(`/reports/export/${type}`, { params, responseType: 'blob' }),
}

/**
 * Parent Portal API
 */
export const parentApi = {
  getChildren: async (params?: { page?: number; limit?: number }) =>
    mapPage(
      await fetchPage<RawParentChildItem>(
        apiClient.get<PaginatedApiResponse<RawParentChildItem>>('/parent/children', {
          params,
        }),
        ['children']
      ),
      normalizeParentChild
    ),
  getChildDetail: async (id: string) =>
    normalizeParentChildDetail(
      await fetchData<RawParentChildDetail>(
        apiClient.get<ApiResponse<RawParentChildDetail>>(`/parent/children/${id}`)
      )
    ),
  getChildDetailForTerm: async (id: string, termId?: string) =>
    normalizeParentChildDetail(
      await fetchData<RawParentChildDetail>(
        apiClient.get<ApiResponse<RawParentChildDetail>>(`/parent/children/${id}`, {
          params: termId ? { termId } : undefined,
        })
      )
    ),
  getChildAttendance: async (id: string, params?: Record<string, unknown>) =>
    mapPage(
      await fetchPage<RawStudentAttendanceItem>(
        apiClient.get<PaginatedApiResponse<RawStudentAttendanceItem>>(
          `/parent/children/${id}/attendance`,
          { params }
        ),
        ['attendance']
      ),
      normalizeStudentAttendanceItem
    ),
  getChildGrades: async (id: string, params?: Record<string, unknown>) => {
    const data = await fetchData<Record<string, unknown>>(
      apiClient.get<ApiResponse<Record<string, unknown>>>(`/parent/children/${id}/grades`, { params })
    )

    return normalizeCollection<RawGradeItem>(data, ['grades']).map(normalizeGradeRecord)
  },
  getChildFees: async (id: string, params?: Record<string, unknown>) => {
    const data = await fetchData<Record<string, unknown>>(
      apiClient.get<ApiResponse<Record<string, unknown>>>(`/parent/children/${id}/fees`, { params })
    )

    return normalizeCollection<RawFinanceAccountItem>(data, ['feeAccounts']).map(normalizeFinanceAccount)
  },
  getChildReportCard: (id: string, termId: string) =>
    fetchData(
      apiClient.get<ApiResponse<Record<string, unknown>>>(`/parent/children/${id}/report-card/${termId}`)
    ),
  getEvents: (params?: { page?: number; limit?: number }) =>
    fetchPage<Event>(
      apiClient.get<PaginatedApiResponse<Event>>('/parent/events', { params }),
      ['events']
    ),
  getAnnouncements: (params?: { page?: number; limit?: number }) =>
    fetchPage<Announcement>(
      apiClient.get<PaginatedApiResponse<Announcement>>('/parent/announcements', { params }),
      ['announcements']
    ),
}

/**
 * Academic API
 */
export const academicApi = {
  getAcademicYears: async (params?: { page?: number; limit?: number }) =>
    mapPage(
      await fetchPage<AcademicYear>(
        apiClient.get<PaginatedApiResponse<AcademicYear>>('/academic-years', {
          params: { limit: 100, ...params },
        })
      ),
      (item) => ({
        id: item.id,
        year: item.year || (item as AcademicYear & { name?: string }).name || '',
      })
    ),
  getTerms: async (yearId: string) => {
    const data = await fetchData<Record<string, unknown>>(
      apiClient.get<ApiResponse<Record<string, unknown>>>(`/academic-years/${yearId}/terms`)
    )

    return normalizeCollection<Term>(data, ['terms'])
  },
}

/**
 * Users API
 */
export interface GetUsersParams {
  page?: number
  limit?: number
  role?: string
  search?: string
}

export const usersApi = {
  getUsers: (params?: GetUsersParams) =>
    fetchPage<User>(
      apiClient.get<PaginatedApiResponse<User>>('/users', { params })
    ),
  createUser: (data: Partial<User> | Record<string, unknown>) =>
    fetchData(apiClient.post<ApiResponse<User>>('/users', data)),
  updateUser: (id: string, data: Partial<User> | Record<string, unknown>) =>
    fetchData(apiClient.put<ApiResponse<User>>(`/users/${id}`, data)),
}
