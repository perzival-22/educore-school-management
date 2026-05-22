import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Button from '@/components/common/Button'
import Table from '@/components/common/Table'
import Badge, { StatusBadge } from '@/components/common/Badge'
import Input from '@/components/common/Input'
import { useAuth } from '@/hooks/useAuth'
import { Role } from '@/types'
import { classesApi, ClassListItem, GradeRecordItem, gradesApi } from '@/services/api'

export default function GradesPage() {
  const { user } = useAuth()
  const [selectedClass, setSelectedClass] = useState<string>('')
  const [selectedSubject, setSelectedSubject] = useState<string>('')
  const [selectedTerm, setSelectedTerm] = useState<number>(1)
  const [page, setPage] = useState(1)

  const { data: classesData, isLoading: classesLoading } = useQuery({
    queryKey: ['classes'],
    queryFn: () => classesApi.getClasses({ limit: 100 }),
  })

  const { data: gradesData, isLoading: gradesLoading } = useQuery({
    queryKey: ['grades', selectedClass],
    queryFn: () => gradesApi.getClassGrades(selectedClass, { page: 1, limit: 100 }),
    enabled: !!selectedClass,
  })

  const classes = classesData?.items || []
  const allGradeEntries = gradesData?.items || []
  const selectedTermLabel = `Term ${selectedTerm}`
  const filteredGradeEntries = allGradeEntries.filter((entry: GradeRecordItem) => {
    const matchesSubject =
      !selectedSubject ||
      entry.subjectName?.toLowerCase().includes(selectedSubject.toLowerCase()) ||
      entry.assessmentName.toLowerCase().includes(selectedSubject.toLowerCase())
    const matchesTerm = !selectedTerm || !entry.termName || entry.termName.includes(selectedTermLabel)

    return matchesSubject && matchesTerm
  })
  const pageSize = 10
  const totalPages = Math.max(1, Math.ceil(filteredGradeEntries.length / pageSize))
  const gradeEntries = filteredGradeEntries.slice((page - 1) * pageSize, page * pageSize)
  const pagination = {
    page,
    pages: totalPages,
  }

  const columns = [
    {
      key: 'studentName' as const,
      label: 'Student Name',
      width: 'w-32',
    },
    {
      key: 'assignmentScore' as const,
      label: 'Assignment',
      render: (value: unknown) => String(value ?? '-'),
    },
    {
      key: 'catScore' as const,
      label: 'CAT',
      render: (value: unknown) => String(value ?? '-'),
    },
    {
      key: 'midtermScore' as const,
      label: 'Midterm',
      render: (value: unknown) => String(value ?? '-'),
    },
    {
      key: 'finalScore' as const,
      label: 'Final',
      render: (value: unknown) => String(value ?? '-'),
    },
    {
      key: 'totalScore' as const,
      label: 'Total',
      render: (value: unknown) => <span className="font-semibold">{String(value ?? '-')}</span>,
    },
    {
      key: 'grade' as const,
      label: 'Grade',
      render: (value: unknown) => (
        <Badge variant="info" size="sm">
          {String(value ?? '-')}
        </Badge>
      ),
    },
  ]

  const isTeacher = user?.role === Role.TEACHER
  const isAdmin = [Role.SCHOOL_ADMIN, Role.HEAD_OF_DEPARTMENT].includes(user?.role as Role)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-neutral-900">Grades Management</h1>
        <p className="text-neutral-600">View and manage student grades</p>
      </div>

      {/* Filters */}
      <Card>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">Class</label>
              <select
                value={selectedClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value)
                  setPage(1)
                }}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="">Select a class</option>
                {classes.map((c: ClassListItem) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">Subject</label>
              <Input
                type="text"
                placeholder="Subject name"
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value)
                  setPage(1)
                }}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">Term</label>
              <select
                value={selectedTerm}
                onChange={(e) => {
                  setSelectedTerm(parseInt(e.target.value))
                  setPage(1)
                }}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="1">Term 1</option>
                <option value="2">Term 2</option>
                <option value="3">Term 3</option>
              </select>
            </div>

            {isTeacher && selectedClass && selectedSubject && (
              <div className="flex items-end">
                <Button
                  size="md"
                  onClick={() => {
                    // Navigate to grade entry page
                      window.location.href = `/grades/entry?class=${selectedClass}&subject=${selectedSubject}&term=${selectedTerm}`
                    }}
                >
                  Enter Grades
                </Button>
              </div>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Status Overview (Admin/HOD) */}
      {isAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardBody className="text-center">
              <p className="text-sm font-medium text-neutral-600 mb-1">Pending Submission</p>
              <p className="text-3xl font-bold text-warning-600">0</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="text-center">
              <p className="text-sm font-medium text-neutral-600 mb-1">Submitted</p>
              <p className="text-3xl font-bold text-success-600">0</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="text-center">
              <p className="text-sm font-medium text-neutral-600 mb-1">Reviewed</p>
              <p className="text-3xl font-bold text-primary-600">0</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="text-center">
              <p className="text-sm font-medium text-neutral-600 mb-1">Finalized</p>
              <p className="text-3xl font-bold text-success-600">0</p>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Grades Table */}
      {selectedClass ? (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">Grade Entries</h2>
          </CardHeader>
          <CardBody>
            <Table
              columns={columns}
              data={gradeEntries}
              keyExtractor={(row) => row.id}
              isLoading={gradesLoading}
              isEmpty={gradeEntries.length === 0}
              emptyMessage="No grade entries found"
            />

            {/* Pagination */}
            {pagination.pages > 1 && (
              <div className="mt-6 flex justify-between items-center">
                <p className="text-sm text-neutral-600">
                  Page {pagination.page} of {pagination.pages}
                </p>
                <div className="space-x-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page === pagination.pages}
                    onClick={() => setPage(Math.min(pagination.pages, page + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="text-center text-neutral-500 py-12">
            Select a class to view grades
          </CardBody>
        </Card>
      )}
    </div>
  )
}
