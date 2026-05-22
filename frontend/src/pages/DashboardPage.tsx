import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Users, BookOpen, UserCheck, DollarSign, Calendar, Bell } from 'lucide-react'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import { Badge, StatusBadge } from '@/components/common/Badge'
import Table from '@/components/common/Table'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import EmptyState from '@/components/common/EmptyState'
import { dashboardApi, admissionsApi, eventsApi, announcementsApi, riskApi, attendanceApi } from '@/services/api'
import { Admission, Event, Announcement, RiskFlag, DashboardStats, Role } from '@/types'
import { cn, formatDate } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'

interface StatCard {
  label: string
  value: string | number
  icon: React.ReactNode
  color: 'blue' | 'green' | 'orange' | 'red'
}

const StatCardComponent = ({ label, value, icon, color }: StatCard) => {
  const colorClasses = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    orange: 'bg-orange-50 text-orange-600',
    red: 'bg-red-50 text-red-600',
  }

  return (
    <Card>
      <CardBody className="flex items-center gap-4">
        <div className={`p-3 rounded-lg ${colorClasses[color]}`}>
          {icon}
        </div>
        <div>
          <p className="text-sm text-neutral-600">{label}</p>
          <p className="text-2xl font-bold text-neutral-900">{value}</p>
        </div>
      </CardBody>
    </Card>
  )
}

interface AttendanceItem {
  classId: string
  className: string
  submitted: boolean
}

interface PanelErrorProps {
  message: string
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message.trim().length > 0) {
      return message
    }
  }

  return fallback
}

const PanelErrorState = ({ message }: PanelErrorProps) => (
  <div className="p-6">
    <div className="rounded-lg border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-800">
      {message}
    </div>
  </div>
)

export default function DashboardPage() {
  const { user } = useAuth()
  const role = user?.role

  const canViewSummaryStats = role
    ? [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.HEAD_OF_DEPARTMENT, Role.BURSAR, Role.REGISTRAR].includes(role)
    : false
  const canViewAdmissions = role
    ? [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR].includes(role)
    : false
  const canViewRisk = role
    ? [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN].includes(role)
    : false
  const canViewAttendanceOverview = role
    ? [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.HEAD_OF_DEPARTMENT].includes(role)
    : false

  // Fetch dashboard stats
  const {
    data: statsData,
    isLoading: statsLoading,
    error: statsError,
  } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => dashboardApi.getStats(),
    enabled: canViewSummaryStats,
    staleTime: 60_000,
    retry: 1,
  })

  // Fetch recent admissions
  const {
    data: admissionsData,
    isLoading: admissionsLoading,
    error: admissionsError,
  } = useQuery({
    queryKey: ['admissions', 'recent'],
    queryFn: async () => (await admissionsApi.getAdmissions({ limit: 5 })).items,
    enabled: canViewAdmissions,
    staleTime: 60_000,
    retry: 1,
  })

  // Fetch students at risk
  const {
    data: riskData,
    isLoading: riskLoading,
    error: riskError,
  } = useQuery({
    queryKey: ['risk-flags'],
    queryFn: async () => (await riskApi.getRiskFlags({ limit: 5 })).items,
    enabled: canViewRisk,
    staleTime: 60_000,
    retry: 1,
  })

  // Fetch upcoming events
  const {
    data: eventsData,
    isLoading: eventsLoading,
    error: eventsError,
  } = useQuery({
    queryKey: ['events', 'upcoming'],
    queryFn: async () => (await eventsApi.getEvents({ limit: 5 })).items,
    staleTime: 60_000,
    retry: 1,
  })

  // Fetch recent announcements
  const {
    data: announcementsData,
    isLoading: announcementsLoading,
    error: announcementsError,
  } = useQuery({
    queryKey: ['announcements', 'recent'],
    queryFn: async () => (await announcementsApi.getAnnouncements({ limit: 3 })).items,
    staleTime: 60_000,
    retry: 1,
  })

  // Fetch today's attendance status
  const {
    data: attendanceData,
    isLoading: attendanceLoading,
    error: attendanceError,
  } = useQuery({
    queryKey: ['attendance', 'today'],
    queryFn: () => attendanceApi.getTodayAttendance(),
    enabled: canViewAttendanceOverview,
    staleTime: 30_000,
    retry: 1,
  })

  // Compute attendance completion data
  const attendanceCompletion = useMemo(() => {
    if (!attendanceData) return []

    return attendanceData.classes.map((item) => ({
      classId: item.classId,
      className: item.className,
      submitted: item.isSubmitted,
    }))
  }, [attendanceData])

  const stats: StatCard[] = useMemo(() => {
    if (!statsData) return []
    return [
      {
        label: 'Total Students',
        value: statsData.totalStudents || 0,
        icon: <Users size={24} />,
        color: 'blue',
      },
      {
        label: 'Total Teachers',
        value: statsData.totalTeachers || 0,
        icon: <BookOpen size={24} />,
        color: 'green',
      },
      {
        label: 'Attendance Today',
        value: `${statsData.presentToday || 0}%`,
        icon: <UserCheck size={24} />,
        color: 'orange',
      },
      {
        label: 'Outstanding Fees',
        value: `KES ${(statsData.outstandingFees || 0).toLocaleString()}`,
        icon: <DollarSign size={24} />,
        color: 'red',
      },
    ]
  }, [statsData])

  const isLoading =
    (canViewSummaryStats && statsLoading) ||
    (canViewAdmissions && admissionsLoading) ||
    (canViewRisk && riskLoading) ||
    eventsLoading ||
    announcementsLoading ||
    (canViewAttendanceOverview && attendanceLoading)

  const showLimitedDashboardNotice = !canViewAdmissions && !canViewRisk && !canViewAttendanceOverview
  const hasPrimaryColumn = canViewAdmissions || canViewAttendanceOverview
  const announcements = announcementsData ?? []
  const admissions = admissionsData ?? []
  const risks = riskData ?? []
  const events = eventsData ?? []

  if (isLoading && !statsData) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-neutral-900">Dashboard</h1>
        <p className="text-neutral-600 mt-1">Welcome back to EduCore School Management System</p>
      </div>

      {/* Statistics Cards */}
      {canViewSummaryStats ? (
        statsError ? (
          <PanelErrorState message={getErrorMessage(statsError, 'Dashboard statistics are temporarily unavailable.')} />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {stats.map((stat, index) => (
              <StatCardComponent key={index} {...stat} />
            ))}
          </div>
        )
      ) : null}

      {showLimitedDashboardNotice ? (
        <Card>
          <CardBody className="flex items-start gap-3">
            <Bell className="mt-0.5 text-primary-600" size={20} />
            <div>
              <p className="font-medium text-neutral-900">Light dashboard mode</p>
              <p className="mt-1 text-sm text-neutral-600">
                Your role shows announcements and upcoming events first to keep the dashboard fast and relevant.
              </p>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Main Content Grid */}
      <div
        className={cn(
          'grid grid-cols-1 gap-6',
          hasPrimaryColumn ? 'lg:grid-cols-3' : 'xl:grid-cols-2'
        )}
      >
        {/* Left Column */}
        {hasPrimaryColumn ? (
          <div className="space-y-6 lg:col-span-2">
          {/* Recent Admissions */}
            {canViewAdmissions ? (
              <Card>
                <CardHeader>
                  <h2 className="text-lg font-semibold text-neutral-900">Recent Admissions</h2>
                </CardHeader>
                <CardBody className="p-0">
                  {admissionsError ? (
                    <PanelErrorState
                      message={getErrorMessage(admissionsError, 'Recent admissions could not be loaded.')}
                    />
                  ) : admissionsLoading ? (
                    <div className="flex justify-center p-6">
                      <LoadingSpinner size="sm" />
                    </div>
                  ) : admissions.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        icon={<Users size={32} />}
                        title="No Recent Admissions"
                        description="No new admissions to display"
                      />
                    </div>
                  ) : (
                    <div className="divide-y">
                      {admissions.map((admission: Admission) => (
                        <div key={admission.id} className="px-6 py-3 transition-colors hover:bg-neutral-50">
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <p className="font-medium text-neutral-900">
                                {admission.firstName} {admission.lastName}
                              </p>
                              <p className="text-sm text-neutral-600">
                                {admission.appliedClass ??
                                  (admission as unknown as { classAppliedFor?: string }).classAppliedFor ??
                                  '-'}
                              </p>
                            </div>
                            <StatusBadge status={admission.status} size="sm" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardBody>
              </Card>
            ) : null}

          {/* Attendance Completion */}
            {canViewAttendanceOverview ? (
              <Card>
                <CardHeader>
                  <h2 className="text-lg font-semibold text-neutral-900">Attendance Completion Today</h2>
                </CardHeader>
                <CardBody className="p-0">
                  {attendanceError ? (
                    <PanelErrorState
                      message={getErrorMessage(attendanceError, 'Attendance completion is temporarily unavailable.')}
                    />
                  ) : attendanceLoading ? (
                    <div className="flex justify-center p-6">
                      <LoadingSpinner size="sm" />
                    </div>
                  ) : (
                    <Table<AttendanceItem>
                      columns={[
                        { key: 'className', label: 'Class', width: 'w-1/3' },
                        {
                          key: 'submitted',
                          label: 'Status',
                          width: 'w-1/3',
                          render: (submitted) => (
                            <Badge variant={submitted ? 'success' : 'warning'} size="sm">
                              {submitted ? 'Submitted' : 'Pending'}
                            </Badge>
                          ),
                        },
                        {
                          key: 'submitted',
                          label: '',
                          width: 'w-1/3',
                          render: (submitted) => (
                            <div className={`h-2 w-full rounded-full ${submitted ? 'bg-green-500' : 'bg-yellow-500'}`} />
                          ),
                        },
                      ]}
                      data={attendanceCompletion}
                      keyExtractor={(row) => row.classId}
                      isEmpty={attendanceCompletion.length === 0}
                      emptyMessage="No attendance data available"
                    />
                  )}
                </CardBody>
              </Card>
            ) : null}
          </div>
        ) : null}

        {/* Right Column */}
        <div className="space-y-6">
          {/* Students at Risk */}
          {canViewRisk ? (
            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold text-neutral-900">Students at Risk</h2>
              </CardHeader>
              <CardBody className="p-0">
                {riskError ? (
                  <PanelErrorState
                    message={getErrorMessage(riskError, 'Risk indicators are temporarily unavailable.')}
                  />
                ) : riskLoading ? (
                  <div className="flex justify-center p-6">
                    <LoadingSpinner size="sm" />
                  </div>
                ) : risks.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={<AlertCircle size={32} />}
                      title="No Students at Risk"
                      description="All students are doing well"
                    />
                  </div>
                ) : (
                  <div className="divide-y">
                    {risks.map((risk: RiskFlag) => (
                      <div key={risk.id} className="px-6 py-3 transition-colors hover:bg-neutral-50">
                        <p className="text-sm font-medium text-neutral-900">
                          Student:{' '}
                          {(risk as unknown as { student?: { firstName?: string; lastName?: string; admissionNumber?: string } }).student?.firstName
                            ? `${(risk as unknown as { student?: { firstName?: string; lastName?: string } }).student?.firstName ?? ''} ${(risk as unknown as { student?: { lastName?: string } }).student?.lastName ?? ''}`.trim()
                            : risk.studentId ??
                              (risk as unknown as { student?: { admissionNumber?: string } }).student?.admissionNumber ??
                              '-'}
                        </p>
                        <p className="mt-1 text-xs text-neutral-600">
                          {risk.description ?? (risk as unknown as { reason?: string }).reason ?? '-'}
                        </p>
                        <Badge
                          variant={
                            (risk.level ?? (risk as unknown as { severity?: string }).severity) === 'CRITICAL'
                              ? 'danger'
                              : (risk.level ?? (risk as unknown as { severity?: string }).severity) === 'HIGH'
                                ? 'warning'
                                : 'info'
                          }
                          size="sm"
                          className="mt-2"
                        >
                          {risk.level ?? (risk as unknown as { severity?: string }).severity ?? 'UNKNOWN'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          ) : null}

          {/* Upcoming Events */}
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-neutral-900">Upcoming Events</h2>
            </CardHeader>
            <CardBody className="p-0">
              {eventsError ? (
                <PanelErrorState
                  message={getErrorMessage(eventsError, 'Upcoming events could not be loaded right now.')}
                />
              ) : eventsLoading ? (
                <div className="flex justify-center p-6">
                  <LoadingSpinner size="sm" />
                </div>
              ) : events.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Calendar size={32} />}
                    title="No Upcoming Events"
                    description="No events scheduled"
                  />
                </div>
              ) : (
                <div className="divide-y">
                  {events.map((event: Event) => (
                    <div key={event.id} className="px-6 py-3 transition-colors hover:bg-neutral-50">
                      <p className="font-medium text-neutral-900 text-sm">{event.title}</p>
                      <p className="mt-1 text-xs text-neutral-600">{formatDate(event.startDate)}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Recent Announcements */}
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-neutral-900">Recent Announcements</h2>
            </CardHeader>
            <CardBody className="p-0">
              {announcementsError ? (
                <PanelErrorState
                  message={getErrorMessage(announcementsError, 'Announcements could not be loaded right now.')}
                />
              ) : announcementsLoading ? (
                <div className="flex justify-center p-6">
                  <LoadingSpinner size="sm" />
                </div>
              ) : announcements.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Bell size={32} />}
                    title="No Announcements"
                    description="No announcements to display"
                  />
                </div>
              ) : (
                <div className="divide-y">
                  {announcements.map((announcement: Announcement) => (
                    <div key={announcement.id} className="px-6 py-3 transition-colors hover:bg-neutral-50">
                      <p className="font-medium text-neutral-900 text-sm">{announcement.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-neutral-600">{announcement.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}
