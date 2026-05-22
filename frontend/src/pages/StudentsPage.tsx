import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Plus, Search, Download, Edit, Eye } from 'lucide-react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Card, CardBody } from '@/components/common/Card'
import { StatusBadge } from '@/components/common/Badge'
import Table from '@/components/common/Table'
import Button from '@/components/common/Button'
import Modal from '@/components/common/Modal'
import Input from '@/components/common/Input'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import {
  studentsApi,
  classesApi,
  reportsApi,
  ClassListItem,
  StudentListItem,
} from '@/services/api'
import { Gender, StudentStatus } from '@/types'

// Form validation schema
const createStudentSchema = z.object({
  firstName: z.string().min(2, 'First name is required'),
  lastName: z.string().min(2, 'Last name is required'),
  admissionNumber: z.string().min(3, 'Admission number is required'),
  gender: z.enum([Gender.MALE, Gender.FEMALE, Gender.OTHER]),
  dateOfBirth: z.string(),
  currentClassId: z.string().min(1, 'Class is required'),
  parentName: z.string().min(2, 'Parent name is required'),
  parentPhoneNumber: z.string().min(10, 'Valid phone number is required'),
  parentEmail: z.string().email('Valid email is required'),
})

type CreateStudentForm = z.infer<typeof createStudentSchema>

interface StudentRow {
  id: string
  admissionNumber: string
  firstName: string
  lastName: string
  currentClassId: string
  className?: string
  gender: Gender
  status: StudentStatus
}

export default function StudentsPage() {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedClass, setSelectedClass] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')
  const [selectedGender, setSelectedGender] = useState('')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { control, handleSubmit, reset, formState: { errors } } = useForm<CreateStudentForm>({
    resolver: zodResolver(createStudentSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      admissionNumber: '',
      gender: Gender.MALE,
      dateOfBirth: '',
      currentClassId: '',
      parentName: '',
      parentPhoneNumber: '',
      parentEmail: '',
    },
  })

  // Fetch students
  const { data: studentsData, isLoading: studentsLoading, refetch: refetchStudents } = useQuery({
    queryKey: ['students', page, limit, searchTerm, selectedClass, selectedStatus, selectedGender],
    queryFn: () =>
      studentsApi.getStudents({
        page,
        limit,
        search: searchTerm || undefined,
        classId: selectedClass || undefined,
        status: selectedStatus || undefined,
        gender: selectedGender || undefined,
      }),
  })

  // Fetch classes for filter
  const { data: classesData } = useQuery({
    queryKey: ['classes'],
    queryFn: () => classesApi.getClasses({ limit: 100 }),
  })

  // Handle add student form submission
  const onSubmit = async (data: CreateStudentForm) => {
    try {
      setIsSubmitting(true)
      await studentsApi.createStudent(data)
      reset()
      setIsAddModalOpen(false)
      refetchStudents()
    } catch (error) {
      console.error('Failed to create student:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle export to CSV
  const handleExport = async () => {
    try {
      const response = await reportsApi.exportCSV('students', {
        classId: selectedClass,
        status: selectedStatus,
      })
      const url = window.URL.createObjectURL(new Blob([response.data as BlobPart]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `students-${new Date().toISOString().split('T')[0]}.csv`)
      document.body.appendChild(link)
      link.click()
      link.parentElement?.removeChild(link)
    } catch (error) {
      console.error('Failed to export:', error)
    }
  }

  // Prepare table data with class names
  const tableData: StudentRow[] = (studentsData?.items || []).map((student: StudentListItem) => ({
    ...student,
    gender: student.gender ?? Gender.OTHER,
    className:
      student.currentClassName ||
      classesData?.items.find((c: ClassListItem) => c.id === student.currentClassId)?.name ||
      'N/A',
  }))

  const totalPages = studentsData?.pagination.pages || 1

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Students</h1>
          <p className="text-neutral-600 mt-1">Manage student records and information</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="md" onClick={handleExport}>
            <Download size={18} className="mr-2" />
            Export
          </Button>
          <Button variant="primary" size="md" onClick={() => setIsAddModalOpen(true)}>
            <Plus size={18} className="mr-2" />
            Add Student
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardBody>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {/* Search */}
            <div className="relative md:col-span-2">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                placeholder="Search by name or admission number..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setPage(1)
                }}
                className="w-full pl-10 pr-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>

            {/* Class Filter */}
            <select
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value)
                setPage(1)
              }}
              className="px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">All Classes</option>
              {classesData?.items.map((c: ClassListItem) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value)
                setPage(1)
              }}
              className="px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">All Status</option>
              <option value={StudentStatus.ACTIVE}>Active</option>
              <option value={StudentStatus.INACTIVE}>Inactive</option>
              <option value={StudentStatus.GRADUATED}>Graduated</option>
              <option value={StudentStatus.SUSPENDED}>Suspended</option>
            </select>

            {/* Gender Filter */}
            <select
              value={selectedGender}
              onChange={(e) => {
                setSelectedGender(e.target.value)
                setPage(1)
              }}
              className="px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">All Gender</option>
              <option value={Gender.MALE}>Male</option>
              <option value={Gender.FEMALE}>Female</option>
              <option value={Gender.OTHER}>Other</option>
            </select>
          </div>
        </CardBody>
      </Card>

      {/* Students Table */}
      <Card>
        <CardBody className="p-0">
          {studentsLoading ? (
            <div className="p-6 flex justify-center">
              <LoadingSpinner size="md" />
            </div>
          ) : (
            <>
              <Table<StudentRow>
                columns={[
                  { key: 'admissionNumber', label: 'Admission #', width: 'w-1/6' },
                  {
                    key: 'firstName',
                    label: 'Name',
                    width: 'w-1/4',
                    render: (_, row) => `${row.firstName} ${row.lastName}`,
                  },
                  { key: 'className', label: 'Class', width: 'w-1/6' },
                  { key: 'gender', label: 'Gender', width: 'w-1/12' },
                  {
                    key: 'status',
                    label: 'Status',
                    width: 'w-1/6',
                    render: (status) => <StatusBadge status={status as string} size="sm" />,
                  },
                  {
                    key: 'id',
                    label: 'Actions',
                    width: 'w-1/6',
                    render: (id) => (
                      <div className="flex gap-2">
                        <button
                          onClick={() => navigate(`/students/${id}`)}
                          className="p-1 text-primary-600 hover:bg-primary-50 rounded transition-colors"
                          title="View student"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          onClick={() => navigate(`/students/${id}`)}
                          className="p-1 text-primary-600 hover:bg-primary-50 rounded transition-colors"
                          title="Edit student"
                        >
                          <Edit size={16} />
                        </button>
                      </div>
                    ),
                  },
                ]}
                data={tableData}
                keyExtractor={(row) => row.id}
                isEmpty={tableData.length === 0}
                emptyMessage="No students found"
                onRowClick={(row) => navigate(`/students/${row.id}`)}
                rowClassName="cursor-pointer"
              />

              {/* Pagination */}
              <div className="px-6 py-4 border-t border-neutral-200 flex items-center justify-between">
                <div className="text-sm text-neutral-600">
                  Showing {tableData.length > 0 ? (page - 1) * limit + 1 : 0} to{' '}
                  {Math.min(page * limit, studentsData?.pagination.total || 0)} of {studentsData?.pagination.total || 0} students
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setPage(Math.max(1, page - 1))}
                    disabled={page === 1}
                  >
                    Previous
                  </Button>
                  <div className="flex items-center gap-2">
                    {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
                      const pageNum = i + 1
                      return (
                        <button
                          key={pageNum}
                          onClick={() => setPage(pageNum)}
                          className={`px-3 py-1 rounded transition-colors ${
                            page === pageNum
                              ? 'bg-primary-600 text-white'
                              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                          }`}
                        >
                          {pageNum}
                        </button>
                      )
                    })}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setPage(Math.min(totalPages, page + 1))}
                    disabled={page === totalPages}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardBody>
      </Card>

      {/* Add Student Modal */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add New Student" size="lg">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Controller
              name="firstName"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="First Name"
                  placeholder="John"
                  error={errors.firstName?.message}
                  required
                />
              )}
            />
            <Controller
              name="lastName"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="Last Name"
                  placeholder="Doe"
                  error={errors.lastName?.message}
                  required
                />
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Controller
              name="admissionNumber"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="Admission Number"
                  placeholder="ADM-2024-001"
                  error={errors.admissionNumber?.message}
                  required
                />
              )}
            />
            <Controller
              name="dateOfBirth"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="Date of Birth"
                  type="date"
                  error={errors.dateOfBirth?.message}
                  required
                />
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                Gender <span className="text-danger-600">*</span>
              </label>
              <Controller
                name="gender"
                control={control}
                render={({ field }) => (
                  <select
                    {...field}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value={Gender.MALE}>Male</option>
                    <option value={Gender.FEMALE}>Female</option>
                    <option value={Gender.OTHER}>Other</option>
                  </select>
                )}
              />
              {errors.gender && <p className="mt-1 text-sm text-danger-600">{errors.gender.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                Class <span className="text-danger-600">*</span>
              </label>
              <Controller
                name="currentClassId"
                control={control}
                render={({ field }) => (
                  <select
                    {...field}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="">Select a class</option>
                    {classesData?.items.map((c: ClassListItem) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              />
              {errors.currentClassId && (
                <p className="mt-1 text-sm text-danger-600">{errors.currentClassId.message}</p>
              )}
            </div>
          </div>

          <Controller
            name="parentName"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                label="Parent Name"
                placeholder="Jane Doe"
                error={errors.parentName?.message}
                required
              />
            )}
          />

          <div className="grid grid-cols-2 gap-4">
            <Controller
              name="parentEmail"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="Parent Email"
                  type="email"
                  placeholder="parent@example.com"
                  error={errors.parentEmail?.message}
                  required
                />
              )}
            />
            <Controller
              name="parentPhoneNumber"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  label="Parent Phone"
                  placeholder="+254712345678"
                  error={errors.parentPhoneNumber?.message}
                  required
                />
              )}
            />
          </div>

          <div className="flex gap-2 justify-end pt-4 border-t border-neutral-200">
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting}>
              Add Student
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
