import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Calendar, DollarSign, FileText, Phone, Trophy, User } from 'lucide-react'
import Badge, { StatusBadge } from '@/components/common/Badge'
import Button from '@/components/common/Button'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Select from '@/components/common/Select'
import Table from '@/components/common/Table'
import { formatDate } from '@/lib/utils'
import {
  FinanceAccountItem,
  GradeRecordItem,
  ParentChildDetail,
  ParentChildItem,
  StudentAttendanceItem,
  parentApi,
} from '@/services/api'

type ParentTab = 'overview' | 'attendance' | 'grades' | 'fees' | 'comments'

const currencyFormatter = new Intl.NumberFormat('en-KE', {
  style: 'currency',
  currency: 'KES',
  maximumFractionDigits: 0,
})

function formatMoney(value: number): string {
  return currencyFormatter.format(value)
}

export default function ParentPortalPage() {
  const [selectedChild, setSelectedChild] = useState<ParentChildItem | null>(null)
  const [selectedTermId, setSelectedTermId] = useState('')
  const [activeTab, setActiveTab] = useState<ParentTab>('overview')

  const { data: childrenData, isLoading: childrenLoading } = useQuery({
    queryKey: ['parentChildren'],
    queryFn: () => parentApi.getChildren({ limit: 20 }),
  })

  const { data: eventsData } = useQuery({
    queryKey: ['parentEvents'],
    queryFn: () => parentApi.getEvents({ limit: 5 }),
  })

  const { data: announcementsData } = useQuery({
    queryKey: ['parentAnnouncements'],
    queryFn: () => parentApi.getAnnouncements({ limit: 5 }),
  })

  const { data: childDetailsData, isLoading: childDetailsLoading } = useQuery({
    queryKey: ['parentChildDetail', selectedChild?.id, selectedTermId],
    queryFn: () =>
      selectedChild
        ? parentApi.getChildDetailForTerm(selectedChild.id, selectedTermId || undefined)
        : null,
    enabled: Boolean(selectedChild?.id),
  })

  const effectiveTermId = selectedTermId || childDetailsData?.selectedTerm?.id || ''

  const { data: attendanceData, isLoading: attendanceLoading } = useQuery({
    queryKey: ['parentChildAttendance', selectedChild?.id, effectiveTermId],
    queryFn: () =>
      selectedChild
        ? parentApi.getChildAttendance(selectedChild.id, {
            limit: 25,
            ...(effectiveTermId && { termId: effectiveTermId }),
          })
        : null,
    enabled: Boolean(selectedChild?.id),
  })

  const { data: gradesData, isLoading: gradesLoading } = useQuery({
    queryKey: ['parentChildGrades', selectedChild?.id, effectiveTermId],
    queryFn: () =>
      selectedChild
        ? parentApi.getChildGrades(selectedChild.id, effectiveTermId ? { termId: effectiveTermId } : undefined)
        : null,
    enabled: Boolean(selectedChild?.id),
  })

  const { data: feesData, isLoading: feesLoading } = useQuery({
    queryKey: ['parentChildFees', selectedChild?.id, effectiveTermId],
    queryFn: () =>
      selectedChild
        ? parentApi.getChildFees(selectedChild.id, effectiveTermId ? { termId: effectiveTermId } : undefined)
        : null,
    enabled: Boolean(selectedChild?.id),
  })

  const children = childrenData?.items || []
  const events = eventsData?.items || []
  const announcements = announcementsData?.items || []
  const childDetails = childDetailsData as ParentChildDetail | null
  const attendanceItems = attendanceData?.items || []
  const grades = gradesData || childDetails?.recentGrades || []
  const feeAccounts = feesData || childDetails?.feeAccounts || []

  const termOptions = useMemo(
    () =>
      (childDetails?.availableTerms || []).map((term) => ({
        label: `${term.academicYearName ? `${term.academicYearName} - ` : ''}${term.name}`,
        value: term.id,
      })),
    [childDetails?.availableTerms]
  )

  const selectedTermLabel =
    termOptions.find((term) => term.value === effectiveTermId)?.label ||
    childDetails?.selectedTerm?.name ||
    'Current term'

  const attendanceColumns = [
    {
      key: 'dateRecorded' as const,
      label: 'Date',
      render: (value: unknown) => (value ? formatDate(value as string) : '-'),
    },
    {
      key: 'status' as const,
      label: 'Status',
      render: (value: unknown) => <StatusBadge status={String(value)} size="sm" />,
    },
    {
      key: 'remarks' as const,
      label: 'Notes',
      render: (value: unknown) => String(value || '-'),
    },
  ]

  const gradeColumns = [
    { key: 'subjectName' as const, label: 'Subject' },
    {
      key: 'totalScore' as const,
      label: 'Score',
      render: (value: unknown) => (typeof value === 'number' ? value.toFixed(1) : '-'),
    },
    {
      key: 'grade' as const,
      label: 'Grade',
      render: (value: unknown) => String(value || '-'),
    },
    {
      key: 'termName' as const,
      label: 'Term',
      render: (value: unknown) => String(value || selectedTermLabel),
    },
  ]

  const feeColumns = [
    {
      key: 'termName' as const,
      label: 'Term',
      render: (value: unknown) => String(value || selectedTermLabel),
    },
    {
      key: 'amount' as const,
      label: 'Expected',
      render: (value: unknown) => formatMoney(Number(value || 0)),
    },
    {
      key: 'amountPaid' as const,
      label: 'Paid',
      render: (value: unknown) => formatMoney(Number(value || 0)),
    },
    {
      key: 'balance' as const,
      label: 'Balance',
      render: (value: unknown) => formatMoney(Number(value || 0)),
    },
    {
      key: 'status' as const,
      label: 'Status',
      render: (value: unknown) => <StatusBadge status={String(value)} size="sm" />,
    },
  ]

  const handleSelectChild = (child: ParentChildItem) => {
    setSelectedChild(child)
    setSelectedTermId('')
    setActiveTab('overview')
  }

  if (!selectedChild) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Parent Portal</h1>
          <p className="text-neutral-600">Student records, fees, attendance, results, and school updates</p>
        </div>

        <section>
          <h2 className="mb-4 text-xl font-semibold text-neutral-900">Your Children</h2>
          {childrenLoading ? (
            <Card>
              <CardBody className="py-8 text-center text-neutral-500">Loading children...</CardBody>
            </Card>
          ) : children.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => handleSelectChild(child)}
                  className="rounded-lg text-left transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <Card className="h-full">
                    <CardBody className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-neutral-900">
                            {child.firstName} {child.lastName}
                          </h3>
                          <p className="text-sm text-neutral-600">{child.currentClassName || 'No class assigned'}</p>
                        </div>
                        <StatusBadge status={child.status} size="sm" />
                      </div>
                      <div className="text-sm">
                        <p className="text-neutral-600">Admission #</p>
                        <p className="font-semibold text-primary-700">{child.admissionNumber}</p>
                      </div>
                      <div className="flex items-center justify-end text-sm font-medium text-primary-700">
                        View student record
                      </div>
                    </CardBody>
                  </Card>
                </button>
              ))}
            </div>
          ) : (
            <Card>
              <CardBody className="py-12 text-center text-neutral-500">
                No students are linked to this parent account.
              </CardBody>
            </Card>
          )}
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section>
            <h2 className="mb-4 text-xl font-semibold text-neutral-900">Upcoming Events</h2>
            <div className="space-y-3">
              {events.length > 0 ? (
                events.map((event) => (
                  <Card key={event.id}>
                    <CardBody>
                      <h3 className="font-semibold text-neutral-900">{event.title}</h3>
                      <p className="mt-1 text-sm text-neutral-600">
                        {formatDate(event.startDate)}{event.location ? ` - ${event.location}` : ''}
                      </p>
                    </CardBody>
                  </Card>
                ))
              ) : (
                <Card>
                  <CardBody className="py-8 text-center text-neutral-500">No upcoming events</CardBody>
                </Card>
              )}
            </div>
          </section>

          <section>
            <h2 className="mb-4 text-xl font-semibold text-neutral-900">Announcements</h2>
            <div className="space-y-3">
              {announcements.length > 0 ? (
                announcements.map((announcement) => (
                  <Card key={announcement.id}>
                    <CardBody>
                      <h3 className="font-semibold text-neutral-900">{announcement.title}</h3>
                      <p className="mt-1 line-clamp-2 text-sm text-neutral-600">{announcement.content}</p>
                    </CardBody>
                  </Card>
                ))
              ) : (
                <Card>
                  <CardBody className="py-8 text-center text-neutral-500">No announcements</CardBody>
                </Card>
              )}
            </div>
          </section>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            onClick={() => {
              setSelectedChild(null)
              setSelectedTermId('')
            }}
          >
            <ArrowLeft size={18} className="mr-2" />
            Children
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-neutral-900">
              {selectedChild.firstName} {selectedChild.lastName}
            </h1>
            <p className="text-neutral-600">{selectedChild.admissionNumber}</p>
          </div>
        </div>

        {termOptions.length > 0 && (
          <div className="w-full lg:w-72">
            <Select
              label="Term"
              value={effectiveTermId}
              onChange={(event) => setSelectedTermId(event.target.value)}
              options={termOptions}
            />
          </div>
        )}
      </div>

      <div className="flex overflow-x-auto border-b border-neutral-200">
        {[
          ['overview', User],
          ['attendance', Calendar],
          ['grades', FileText],
          ['fees', DollarSign],
          ['comments', Phone],
        ].map(([tab, Icon]) => {
          const tabId = tab as ParentTab
          const TabIcon = Icon as typeof User
          return (
            <button
              key={tabId}
              onClick={() => setActiveTab(tabId)}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                activeTab === tabId
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <TabIcon size={16} />
              {tabId.charAt(0).toUpperCase() + tabId.slice(1)}
            </button>
          )
        })}
      </div>

      {childDetailsLoading ? (
        <Card>
          <CardBody className="py-10 text-center text-neutral-500">Loading student record...</CardBody>
        </Card>
      ) : (
        <>
          {activeTab === 'overview' && childDetails && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <Card>
                  <CardBody>
                    <p className="text-sm text-neutral-600">Class</p>
                    <p className="mt-2 text-xl font-semibold">{childDetails.student.currentClassName || '-'}</p>
                  </CardBody>
                </Card>
                <Card>
                  <CardBody>
                    <p className="text-sm text-neutral-600">Attendance</p>
                    <p className="mt-2 text-xl font-semibold text-primary-700">
                      {childDetails.attendanceSummary.attendancePercentage}%
                    </p>
                  </CardBody>
                </Card>
                <Card>
                  <CardBody>
                    <p className="text-sm text-neutral-600">Fees Balance</p>
                    <p className="mt-2 text-xl font-semibold text-danger-700">
                      {formatMoney(childDetails.feeBalance.balance)}
                    </p>
                  </CardBody>
                </Card>
                <Card>
                  <CardBody>
                    <p className="text-sm text-neutral-600">Status</p>
                    <div className="mt-2">
                      <StatusBadge status={childDetails.student.status} size="sm" />
                    </div>
                  </CardBody>
                </Card>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <h2 className="font-semibold">Student Information</h2>
                  </CardHeader>
                  <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Info label="Name" value={`${childDetails.student.firstName} ${childDetails.student.lastName}`} />
                    <Info label="Class" value={childDetails.student.currentClassName || '-'} />
                    <Info label="Class Teacher" value={childDetails.student.classTeacherName || '-'} />
                    <Info
                      label="Enrolled"
                      value={childDetails.student.enrollmentDate ? formatDate(childDetails.student.enrollmentDate) : '-'}
                    />
                    <Info label="Gender" value={childDetails.student.gender || '-'} />
                    <Info
                      label="Date of Birth"
                      value={childDetails.student.dateOfBirth ? formatDate(childDetails.student.dateOfBirth) : '-'}
                    />
                    <div className="md:col-span-2">
                      <p className="mb-2 text-sm text-neutral-600">Sports</p>
                      {childDetails.student.sports.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {childDetails.student.sports.map((sport) => (
                            <Badge key={sport} variant="info" size="sm" className="inline-flex items-center">
                              <Trophy size={14} className="mr-1" />
                              {sport}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="font-medium text-neutral-900">-</p>
                      )}
                    </div>
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader>
                    <h2 className="font-semibold">Parent Details</h2>
                  </CardHeader>
                  <CardBody className="space-y-4">
                    {childDetails.student.guardians.length > 0 ? (
                      childDetails.student.guardians.map((guardian) => (
                        <div key={guardian.id} className="border-b border-neutral-200 pb-4 last:border-0 last:pb-0">
                          <p className="font-semibold text-neutral-900">
                            {guardian.firstName} {guardian.lastName}
                          </p>
                          <p className="text-sm text-neutral-600">{guardian.relationship}</p>
                          <p className="mt-2 text-sm text-neutral-700">{guardian.phone}</p>
                          <p className="text-sm text-neutral-700">{guardian.email}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-neutral-500">No guardian details available</p>
                    )}
                  </CardBody>
                </Card>
              </div>
            </div>
          )}

          {activeTab === 'attendance' && (
            <Card>
              <CardHeader>
                <h2 className="font-semibold">Attendance for {selectedTermLabel}</h2>
              </CardHeader>
              <CardBody className="p-0">
                <Table<StudentAttendanceItem>
                  columns={attendanceColumns}
                  data={attendanceItems}
                  keyExtractor={(row) => row.id}
                  isLoading={attendanceLoading}
                  isEmpty={attendanceItems.length === 0}
                  emptyMessage="No attendance records for this term"
                />
              </CardBody>
            </Card>
          )}

          {activeTab === 'grades' && (
            <Card>
              <CardHeader>
                <h2 className="font-semibold">Results for {selectedTermLabel}</h2>
              </CardHeader>
              <CardBody className="p-0">
                <Table<GradeRecordItem>
                  columns={gradeColumns}
                  data={grades}
                  keyExtractor={(row) => row.id}
                  isLoading={gradesLoading}
                  isEmpty={grades.length === 0}
                  emptyMessage="No results for this term"
                />
              </CardBody>
            </Card>
          )}

          {activeTab === 'fees' && (
            <Card>
              <CardHeader>
                <h2 className="font-semibold">Fees for {selectedTermLabel}</h2>
              </CardHeader>
              <CardBody className="p-0">
                <Table<FinanceAccountItem>
                  columns={feeColumns}
                  data={feeAccounts}
                  keyExtractor={(row) => row.id}
                  isLoading={feesLoading}
                  isEmpty={feeAccounts.length === 0}
                  emptyMessage="No fee account for this term"
                />
              </CardBody>
            </Card>
          )}

          {activeTab === 'comments' && (
            <Card>
              <CardHeader>
                <h2 className="font-semibold">Teacher Comments</h2>
              </CardHeader>
              <CardBody className="space-y-4">
                {childDetails?.recentComments.length ? (
                  childDetails.recentComments.map((comment) => (
                    <div key={comment.id} className="border-b border-neutral-200 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-start justify-between gap-4">
                        <p className="font-medium text-neutral-900">{comment.authorName || 'School staff'}</p>
                        <p className="text-xs text-neutral-500">{formatDate(comment.createdAt)}</p>
                      </div>
                      <p className="mt-1 text-sm text-neutral-700">{comment.content}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-neutral-500">No visible comments for this term</p>
                )}
              </CardBody>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm text-neutral-600">{label}</p>
      <p className="mt-1 font-medium text-neutral-900">{value}</p>
    </div>
  )
}
