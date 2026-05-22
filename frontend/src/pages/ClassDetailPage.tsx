import React, { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import {
  attendanceApi,
  ClassAttendanceItem,
  classesApi,
  StudentListItem,
} from '@/services/api'
import { useAuth } from '@/hooks/useAuth'
import { Role } from '@/types'
import Button from '@/components/common/Button'
import Card, { CardHeader, CardBody } from '@/components/common/Card'
import Modal from '@/components/common/Modal'
import Table from '@/components/common/Table'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { StatusBadge } from '@/components/common/Badge'

const ClassDetailPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<'students' | 'teachers' | 'attendance'>('students')
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false)

  const isAdmin = [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN].includes(user?.role as Role)

  // Fetch class
  const {
    data: classResponse,
    isLoading: classLoading,
    error: classError,
  } = useQuery({
    queryKey: ['class', id],
    queryFn: () => classesApi.getClass(id!),
    enabled: !!id,
  })

  // Fetch class students
  const {
    data: studentsResponse,
    isLoading: studentsLoading,
  } = useQuery({
    queryKey: ['class-students', id],
    queryFn: () => classesApi.getClassStudents(id!, { limit: 100 }),
    enabled: !!id && activeTab === 'students',
  })

  // Fetch class attendance
  const {
    data: attendanceResponse,
    isLoading: attendanceLoading,
  } = useQuery({
    queryKey: ['class-attendance', id],
    queryFn: () => attendanceApi.getClassAttendance(id!, { limit: 50 }),
    enabled: !!id && activeTab === 'attendance',
  })

  const klass = classResponse

  if (classLoading) {
    return <LoadingSpinner fullScreen />
  }

  if (classError || !klass) {
    return (
      <div className="text-center py-8">
        <p className="text-neutral-600">Class not found</p>
        <Button onClick={() => navigate('/classes')} className="mt-4">
          Back to Classes
        </Button>
      </div>
    )
  }

  const students = studentsResponse?.items || []
  const attendance = attendanceResponse?.items || []

  const studentColumns = [
    {
      key: 'firstName',
      label: 'Name',
      render: (value: unknown, row: StudentListItem) => `${row.firstName} ${row.lastName}`,
    },
    {
      key: 'admissionNumber',
      label: 'Admission #',
    },
    {
      key: 'gender',
      label: 'Gender',
    },
    {
      key: 'status',
      label: 'Status',
      render: (value: unknown) => <StatusBadge status={value as string} size="sm" />,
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

  const attendanceColumns = [
    {
      key: 'dateRecorded',
      label: 'Date',
      render: (value: unknown) => new Date(value as string).toLocaleDateString(),
    },
    {
      key: 'recordedBy',
      label: 'Recorded By',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-neutral-600">
        <button
          onClick={() => navigate('/classes')}
          className="hover:text-primary-600 flex items-center gap-1"
        >
          <ArrowLeft size={16} />
          Classes
        </button>
        <span>/</span>
        <span className="text-neutral-900 font-medium">{klass.name}</span>
      </div>

      {/* Class Info Card */}
      <Card>
        <CardHeader>
          <h1 className="text-2xl font-bold text-neutral-900">{klass.name}</h1>
        </CardHeader>
        <CardBody className="grid grid-cols-2 gap-6">
          <div>
            <p className="text-sm text-neutral-600 mb-1">Level</p>
            <p className="font-medium text-neutral-900">{klass.level}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600 mb-1">Academic Year</p>
            <p className="font-medium text-neutral-900">{klass.academicYear}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600 mb-1">Class Teacher</p>
            <p className="font-medium text-neutral-900">{klass.classTeacherId || '-'}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600 mb-1">Enrollment</p>
            <p className="font-medium text-neutral-900">
              {klass.studentCount || 0} / {klass.capacity} students
            </p>
          </div>
        </CardBody>
      </Card>

      {/* Tabs */}
      <div className="border-b border-neutral-200">
        <div className="flex gap-8">
          {(['students', 'teachers', 'attendance'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-1 py-3 border-b-2 font-medium transition-colors ${
                activeTab === tab
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Students Tab */}
      {activeTab === 'students' && (
        <div>
          {isAdmin && (
            <div className="mb-4">
              <Button size="sm" className="flex items-center gap-2">
                <Plus size={16} />
                Enroll Student
              </Button>
            </div>
          )}
          <Table<StudentListItem>
            columns={studentColumns}
            data={students}
            keyExtractor={(row) => row.id}
            isLoading={studentsLoading}
            isEmpty={students.length === 0}
            emptyMessage="No students enrolled in this class"
          />
        </div>
      )}

      {/* Teachers Tab */}
      {activeTab === 'teachers' && (
        <div>
          {isAdmin && (
            <div className="mb-4">
              <Button size="sm" className="flex items-center gap-2">
                <Plus size={16} />
                Add Teacher Assignment
              </Button>
            </div>
          )}
          <Card>
            <CardBody className="text-center text-neutral-600 py-8">
              Teacher assignments management coming soon
            </CardBody>
          </Card>
        </div>
      )}

      {/* Attendance Tab */}
      {activeTab === 'attendance' && (
        <div>
          {isAdmin && (
            <div className="mb-4">
              <Button
                size="sm"
                onClick={() => navigate(`/attendance/mark/${id}`)}
              >
                Mark Attendance
              </Button>
            </div>
          )}
          <Table<ClassAttendanceItem>
            columns={attendanceColumns}
            data={attendance}
            keyExtractor={(row) => row.id}
            isLoading={attendanceLoading}
            isEmpty={attendance.length === 0}
            emptyMessage="No attendance records yet"
          />
        </div>
      )}
    </div>
  )
}

export default ClassDetailPage
