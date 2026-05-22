import React, { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, User, Calendar, FileText, DollarSign, MessageSquare, Phone, Trophy } from 'lucide-react'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import { Badge, StatusBadge } from '@/components/common/Badge'
import Table from '@/components/common/Table'
import Button from '@/components/common/Button'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import EmptyState from '@/components/common/EmptyState'
import {
  classesApi,
  ClassListItem,
  GradeRecordItem,
  StudentCommentItem,
  StudentAttendanceItem,
  studentsApi,
} from '@/services/api'
import { formatDate } from '@/lib/utils'

type TabType = 'profile' | 'attendance' | 'grades' | 'finance' | 'comments'

export default function StudentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<TabType>('profile')
  const [commentText, setCommentText] = useState('')

  if (!id) {
    return <div>Student ID not found</div>
  }

  // Fetch student
  const { data: studentData, isLoading: studentLoading } = useQuery({
    queryKey: ['student', id],
    queryFn: () => studentsApi.getStudent(id),
  })

  // Fetch student attendance
  const { data: attendanceData, isLoading: attendanceLoading } = useQuery({
    queryKey: ['student-attendance', id],
    queryFn: () => studentsApi.getStudentAttendance(id, { limit: 10 }),
    enabled: activeTab === 'attendance',
  })

  // Fetch student grades
  const { data: gradesData, isLoading: gradesLoading } = useQuery({
    queryKey: ['student-grades', id],
    queryFn: () => studentsApi.getStudentGrades(id, { limit: 50 }),
    enabled: activeTab === 'grades',
  })

  // Fetch student fees
  const { data: feesData, isLoading: feesLoading } = useQuery({
    queryKey: ['student-fees', id],
    queryFn: () => studentsApi.getStudentFees(id),
    enabled: activeTab === 'finance',
  })

  // Fetch student comments
  const { data: commentsData, isLoading: commentsLoading } = useQuery({
    queryKey: ['student-comments', id],
    queryFn: () => studentsApi.getStudentComments(id, { limit: 20 }),
    enabled: activeTab === 'comments',
  })

  // Fetch classes for class name mapping
  const { data: classesData } = useQuery({
    queryKey: ['classes'],
    queryFn: () => classesApi.getClasses({ limit: 100 }),
  })

  if (studentLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (!studentData) {
    return (
      <div className="text-center py-12">
        <p className="text-neutral-600">Student not found</p>
      </div>
    )
  }

  const currentClass = classesData?.items.find((c: ClassListItem) => c.id === studentData.currentClassId)
  const attendanceItems = attendanceData?.items || []
  const gradeItems = gradesData?.items || []
  const commentItems = commentsData?.items || []
  const primaryFeeAccount = feesData?.[0]

  // Calculate attendance statistics
  const attendanceStats = {
    totalDays: attendanceData?.pagination.total || attendanceItems.length,
    present: attendanceItems.filter((a: StudentAttendanceItem) => a.status === 'PRESENT').length,
    absent: attendanceItems.filter((a: StudentAttendanceItem) => a.status === 'ABSENT').length,
    late: attendanceItems.filter((a: StudentAttendanceItem) => a.status === 'LATE').length,
    excused: attendanceItems.filter((a: StudentAttendanceItem) => a.status === 'EXCUSED').length,
  }

  const attendancePercentage = attendanceStats.totalDays
    ? Math.round(((attendanceStats.present + attendanceStats.excused) / attendanceStats.totalDays) * 100)
    : 0

  const tabs: Array<{ id: TabType; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Profile', icon: <User size={18} /> },
    { id: 'attendance', label: 'Attendance', icon: <Calendar size={18} /> },
    { id: 'grades', label: 'Grades', icon: <FileText size={18} /> },
    { id: 'finance', label: 'Finance', icon: <DollarSign size={18} /> },
    { id: 'comments', label: 'Comments', icon: <MessageSquare size={18} /> },
  ]

  return (
    <div className="space-y-6">
      {/* Breadcrumb and Header */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/students')}
          className="p-2 hover:bg-neutral-100 rounded-lg transition-colors"
        >
          <ArrowLeft size={20} className="text-neutral-600" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">
            {studentData.firstName} {studentData.lastName}
          </h1>
          <p className="text-neutral-600 mt-1">Admission Number: {studentData.admissionNumber}</p>
        </div>
      </div>

      {/* Tab Navigation */}
      <Card>
        <CardBody className="p-0">
          <div className="flex overflow-x-auto border-b border-neutral-200">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-4 font-medium transition-colors border-b-2 ${
                  activeTab === tab.id
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Tab Content */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Student Information Card */}
          <div className="lg:col-span-2 space-y-4">
            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold text-neutral-900">Student Information</h2>
              </CardHeader>
              <CardBody className="space-y-4">
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <p className="text-sm text-neutral-600 mb-1">First Name</p>
                    <p className="font-medium text-neutral-900">{studentData.firstName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-neutral-600 mb-1">Last Name</p>
                    <p className="font-medium text-neutral-900">{studentData.lastName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-neutral-600 mb-1">Admission Number</p>
                    <p className="font-medium text-neutral-900">{studentData.admissionNumber}</p>
                  </div>
                  <div>
                    <p className="text-sm text-neutral-600 mb-1">Gender</p>
                    <p className="font-medium text-neutral-900">{studentData.gender}</p>
                  </div>
                  <div>
                    <p className="text-sm text-neutral-600 mb-1">Date of Birth</p>
                    <p className="font-medium text-neutral-900">{formatDate(studentData.dateOfBirth)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-neutral-600 mb-1">Status</p>
                    <StatusBadge status={studentData.status} size="sm" />
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm text-neutral-600 mb-1">Current Class</p>
                    <p className="font-medium text-neutral-900">{currentClass?.name || 'N/A'}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm text-neutral-600 mb-1">Enrollment Date</p>
                    <p className="font-medium text-neutral-900">{formatDate(studentData.enrollmentDate)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm text-neutral-600 mb-2">Sports</p>
                    {studentData.sports?.length ? (
                      <div className="flex flex-wrap gap-2">
                        {studentData.sports.map((sport) => (
                          <Badge key={sport} variant="info" size="sm" className="inline-flex items-center gap-1">
                            <Trophy size={14} />
                            {sport}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="font-medium text-neutral-900">-</p>
                    )}
                  </div>
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Guardian Information */}
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-neutral-900">Guardian Information</h2>
            </CardHeader>
            <CardBody className="space-y-4">
              <div>
                <p className="text-sm text-neutral-600 mb-2">Name</p>
                <p className="font-medium text-neutral-900">{studentData.parentName}</p>
              </div>
              <div>
                <p className="text-sm text-neutral-600 mb-2">Email</p>
                <p className="font-medium text-neutral-900 break-all">{studentData.parentEmail}</p>
              </div>
              <div>
                <p className="text-sm text-neutral-600 mb-2">Phone Number</p>
                <div className="flex items-center gap-2">
                  <Phone size={16} className="text-neutral-400" />
                  <p className="font-medium text-neutral-900">{studentData.parentPhoneNumber}</p>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="space-y-6">
          {/* Attendance Summary */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card>
              <CardBody className="text-center">
                <p className="text-sm text-neutral-600">Total Days</p>
                <p className="text-2xl font-bold text-neutral-900 mt-1">{attendanceStats.totalDays}</p>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="text-center">
                <p className="text-sm text-neutral-600">Present</p>
                <p className="text-2xl font-bold text-green-600 mt-1">{attendanceStats.present}</p>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="text-center">
                <p className="text-sm text-neutral-600">Absent</p>
                <p className="text-2xl font-bold text-red-600 mt-1">{attendanceStats.absent}</p>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="text-center">
                <p className="text-sm text-neutral-600">Late</p>
                <p className="text-2xl font-bold text-yellow-600 mt-1">{attendanceStats.late}</p>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="text-center">
                <p className="text-sm text-neutral-600">Rate</p>
                <p className="text-2xl font-bold text-blue-600 mt-1">{attendancePercentage}%</p>
              </CardBody>
            </Card>
          </div>

          {/* Recent Attendance Records */}
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-neutral-900">Recent Attendance Records</h2>
            </CardHeader>
            <CardBody className="p-0">
              {attendanceLoading ? (
                <div className="p-6 flex justify-center">
                  <LoadingSpinner size="sm" />
                </div>
              ) : attendanceItems.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Calendar size={32} />}
                    title="No Attendance Records"
                    description="No attendance records found for this student"
                  />
                </div>
              ) : (
                <Table<StudentAttendanceItem>
                  columns={[
                    {
                      key: 'dateRecorded',
                      label: 'Date',
                      render: (date) => formatDate(date as string),
                    },
                    {
                      key: 'status',
                      label: 'Status',
                      render: (status) => (
                        <Badge
                          variant={
                            status === 'PRESENT'
                              ? 'success'
                              : status === 'ABSENT'
                                ? 'danger'
                                : 'warning'
                          }
                          size="sm"
                        >
                          {status as string}
                        </Badge>
                      ),
                    },
                    {
                      key: 'remarks',
                      label: 'Remarks',
                      render: (remarks) => remarks || '-',
                    },
                  ]}
                  data={attendanceItems}
                  keyExtractor={(row) => row.id}
                  isEmpty={attendanceItems.length === 0}
                />
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {activeTab === 'grades' && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-neutral-900">Student Grades</h2>
          </CardHeader>
          <CardBody className="p-0">
            {gradesLoading ? (
              <div className="p-6 flex justify-center">
                <LoadingSpinner size="sm" />
              </div>
            ) : gradeItems.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<FileText size={32} />}
                  title="No Grades"
                  description="No grade records found for this student"
                />
              </div>
            ) : (
              <Table<GradeRecordItem>
                columns={[
                  { key: 'assessmentName', label: 'Assessment', width: 'w-1/4' },
                  {
                    key: 'score',
                    label: 'Score',
                    width: 'w-1/6',
                    render: (score, row: GradeRecordItem) => `${score}/${row.maxScore}`,
                  },
                  {
                    key: 'percentage',
                    label: 'Percentage',
                    width: 'w-1/6',
                    render: (percentage) => `${percentage}%`,
                  },
                  {
                    key: 'letterGrade',
                    label: 'Grade',
                    width: 'w-1/6',
                    render: (grade) => grade || '-',
                  },
                  {
                    key: 'recordedAt',
                    label: 'Date',
                    width: 'w-1/4',
                    render: (date) => formatDate(date as string),
                  },
                ]}
                data={gradeItems}
                keyExtractor={(row) => row.id}
                isEmpty={gradeItems.length === 0}
              />
            )}
          </CardBody>
        </Card>
      )}

      {activeTab === 'finance' && (
        <div className="space-y-6">
          {/* Fee Account Summary */}
          {feesLoading ? (
            <div className="flex justify-center py-12">
              <LoadingSpinner size="md" />
            </div>
          ) : primaryFeeAccount ? (
            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold text-neutral-900">Fee Account Summary</h2>
              </CardHeader>
              <CardBody>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm text-neutral-600">Expected Amount</p>
                    <p className="text-2xl font-bold text-neutral-900 mt-2">
                      KES {primaryFeeAccount.amount.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-neutral-600">Amount Paid</p>
                    <p className="text-2xl font-bold text-green-600 mt-2">
                      KES {primaryFeeAccount.amountPaid.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-neutral-600">Balance</p>
                    <p className="text-2xl font-bold text-red-600 mt-2">
                      KES {primaryFeeAccount.balance.toLocaleString()}
                    </p>
                  </div>
                </div>
                <div className="mt-6 pt-6 border-t border-neutral-200">
                  <p className="text-sm text-neutral-600 mb-2">Status</p>
                  <StatusBadge status={primaryFeeAccount.status} size="sm" />
                </div>
              </CardBody>
            </Card>
          ) : null}
        </div>
      )}

      {activeTab === 'comments' && (
        <div className="space-y-6">
          {/* Add Comment Form */}
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-neutral-900">Add Comment</h2>
            </CardHeader>
            <CardBody className="space-y-4">
              <textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a comment about this student..."
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                rows={4}
              />
              <div className="flex justify-end">
                <Button variant="primary" size="sm">
                  Add Comment
                </Button>
              </div>
            </CardBody>
          </Card>

          {/* Comments List */}
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-neutral-900">Comments</h2>
            </CardHeader>
            <CardBody className="space-y-4">
              {commentsLoading ? (
                <div className="flex justify-center py-6">
                  <LoadingSpinner size="sm" />
                </div>
              ) : commentItems.length === 0 ? (
                <EmptyState
                  icon={<MessageSquare size={32} />}
                  title="No Comments"
                  description="No comments added yet"
                />
              ) : (
                <div className="space-y-4">
                  {commentItems.map((comment: StudentCommentItem) => (
                    <div key={comment.id} className="pb-4 border-b border-neutral-200 last:border-0">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-medium text-neutral-900">
                            {comment.authorName || `User ID: ${comment.authorId}`}
                          </p>
                          <p className="text-sm text-neutral-600 mt-1">{comment.content}</p>
                        </div>
                        <p className="text-xs text-neutral-500">{formatDate(comment.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  )
}
