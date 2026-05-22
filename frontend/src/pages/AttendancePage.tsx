import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Calendar, CheckCircle, AlertCircle, Plus } from 'lucide-react'
import { attendanceApi, classesApi, ClassListItem } from '@/services/api'
import { useAuth } from '@/hooks/useAuth'
import { Role } from '@/types'
import Button from '@/components/common/Button'
import Card, { CardHeader, CardBody } from '@/components/common/Card'
import Table from '@/components/common/Table'
import Badge from '@/components/common/Badge'

interface AttendanceOverviewRow {
  classId: string
  className: string
  submittedAt?: string
  status: 'submitted' | 'pending'
  recordedBy: string
}

interface AttendanceRecord {
  id: string
  classId: string
  date: string
  status: 'submitted' | 'pending'
  recordedBy: string
}

const AttendancePage = () => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split('T')[0]
  )
  const [selectedClass, setSelectedClass] = useState('')

  const isAdmin = [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN].includes(user?.role as Role)
  const isTeacher = user?.role === Role.TEACHER

  // Fetch today's attendance (admin view)
  const {
    data: todayAttendanceResponse,
    isLoading: todayLoading,
  } = useQuery({
    queryKey: ['attendance-today'],
    queryFn: () => attendanceApi.getTodayAttendance(),
    enabled: isAdmin,
  })

  // Fetch classes (for teacher view and filtering)
  const {
    data: classesResponse,
    isLoading: classesLoading,
  } = useQuery({
    queryKey: ['classes-for-attendance'],
    queryFn: () => classesApi.getClasses({ limit: 100 }),
  })

  // Fetch attendance history
  const {
    data: historyResponse,
    isLoading: historyLoading,
  } = useQuery({
    queryKey: ['attendance-history', selectedDate, selectedClass],
    queryFn: () =>
      attendanceApi.getClassAttendance(selectedClass || '', {
        dateFrom: selectedDate,
        dateTo: selectedDate,
      }),
    enabled: !!selectedClass,
  })

  const todayAttendance: AttendanceOverviewRow[] = (todayAttendanceResponse?.classes || []).map((row) => ({
    classId: row.classId,
    className: row.className,
    status: row.isSubmitted ? 'submitted' : 'pending',
    recordedBy: row.isSubmitted ? 'Recorded' : '-',
    submittedAt: undefined,
  }))

  const classes = classesResponse?.items ?? []
  const history = historyResponse?.items ?? []

  // Admin view: today's attendance overview
  if (isAdmin) {
    const adminColumns = [
      {
        key: 'className',
        label: 'Class',
      },
      {
        key: 'status',
        label: 'Status',
        render: (value: unknown) => (
          <Badge
            variant={value === 'submitted' ? 'success' : 'warning'}
            size="sm"
          >
            {String(value).toUpperCase()}
          </Badge>
        ),
      },
      {
        key: 'recordedBy',
        label: 'Recorded By',
      },
      {
        key: 'submittedAt',
        label: 'Submitted At',
        render: (value: unknown) =>
          value ? new Date(value as string).toLocaleTimeString() : '-',
      },
      {
        key: 'id',
        label: 'Actions',
        render: () => (
          <Button variant="ghost" size="sm" className="text-primary-600">
            View
          </Button>
        ),
      },
    ]

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Attendance Overview</h1>
          <p className="text-neutral-600 mt-1">Monitor attendance submissions across all classes</p>
        </div>

        {/* Today's Summary */}
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardBody className="text-center py-6">
              <div className="text-3xl font-bold text-primary-600">
                {todayAttendance.filter((a: any) => a.status === 'submitted').length}
              </div>
              <p className="text-neutral-600 mt-2">Submitted</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="text-center py-6">
              <div className="text-3xl font-bold text-warning-600">
                {todayAttendance.filter((a: any) => a.status === 'pending').length}
              </div>
              <p className="text-neutral-600 mt-2">Pending</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="text-center py-6">
              <div className="text-3xl font-bold text-neutral-600">
                {todayAttendance.length}
              </div>
              <p className="text-neutral-600 mt-2">Total Classes</p>
            </CardBody>
          </Card>
        </div>

        {/* Attendance Table */}
        <Table<any>
          columns={adminColumns}
          data={todayAttendance}
          keyExtractor={(row) => row.classId}
          isLoading={todayLoading}
          isEmpty={todayAttendance.length === 0}
          emptyMessage="No attendance records yet"
        />
      </div>
    )
  }

  // Teacher view: list of assigned classes with mark attendance buttons
  if (isTeacher) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Mark Attendance</h1>
          <p className="text-neutral-600 mt-1">Record attendance for your classes</p>
        </div>

        {/* My Classes */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((klass: ClassListItem) => (
            <Card key={klass.id}>
              <CardHeader>
                <h3 className="font-semibold text-neutral-900">{klass.name}</h3>
              </CardHeader>
              <CardBody className="space-y-3">
                <div>
                  <p className="text-sm text-neutral-600">Level</p>
                  <p className="font-medium">{klass.level}</p>
                </div>
                <div>
                  <p className="text-sm text-neutral-600">Students</p>
                  <p className="font-medium">{klass.studentCount || 0}</p>
                </div>
                <Button
                  onClick={() => navigate(`/attendance/mark/${klass.id}`)}
                  className="w-full flex items-center justify-center gap-2"
                >
                  <Plus size={16} />
                  Mark Attendance
                </Button>
              </CardBody>
            </Card>
          ))}
        </div>

        {classes.length === 0 && (
          <Card>
            <CardBody className="text-center py-8 text-neutral-600">
              No classes assigned to you yet
            </CardBody>
          </Card>
        )}
      </div>
    )
  }

  return null
}

export default AttendancePage
