import React, { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import {
  academicApi,
  AcademicYear,
  classesApi,
  ClassListItem,
  teachersApi,
  TeacherListItem,
} from '@/services/api'
import { useAuth } from '@/hooks/useAuth'
import { Role } from '@/types'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Select from '@/components/common/Select'
import Modal from '@/components/common/Modal'
import Card, { CardBody } from '@/components/common/Card'
import Table from '@/components/common/Table'

interface AddClassFormData {
  name: string
  level: string
  stream?: string
  classTeacherId?: string
  academicYearId: string
}

interface ClassesFilters {
  search: string
  academicYear: string
  page: number
  limit: number
}

const ClassesPage = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [filters, setFilters] = useState<ClassesFilters>({
    search: '',
    academicYear: '',
    page: 1,
    limit: 10,
  })
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const { register, handleSubmit, reset, formState: { errors } } = useForm<AddClassFormData>()

  const isAdmin = [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN].includes(user?.role as Role)

  // Fetch classes
  const {
    data: classesResponse,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['classes', filters],
    queryFn: () =>
      classesApi.getClasses({
        page: filters.page,
        limit: filters.limit,
        search: filters.search || undefined,
        academicYear: filters.academicYear || undefined,
      }),
  })

  // Fetch academic years
  const { data: academicYearsResponse } = useQuery({
    queryKey: ['academic-years'],
    queryFn: () => academicApi.getAcademicYears(),
  })

  // Fetch teachers for assignment
  const { data: teachersResponse } = useQuery({
    queryKey: ['teachers-for-classes'],
    queryFn: () => teachersApi.getTeachers({ limit: 100 }),
    enabled: isAddModalOpen,
  })

  // Create class mutation
  const createClassMutation = useMutation({
    mutationFn: (data: AddClassFormData) => classesApi.createClass(data),
    onSuccess: () => {
      reset()
      setIsAddModalOpen(false)
      refetch()
    },
  })

  const classes = classesResponse?.items || []
  const pagination = classesResponse?.pagination || { page: 1, pages: 1, total: 0 }

  const handleAddClass = handleSubmit((data) => {
    createClassMutation.mutate(data)
  })

  const handleRowClick = (cls: ClassListItem) => {
    navigate(`/classes/${cls.id}`)
  }

  const handleSearch = (value: string) => {
    setFilters((prev) => ({ ...prev, search: value, page: 1 }))
  }

  const columns = [
    {
      key: 'name',
      label: 'Class Name',
    },
    {
      key: 'level',
      label: 'Level',
    },
    {
      key: 'academicYear',
      label: 'Academic Year',
    },
    {
      key: 'studentCount',
      label: 'Students',
      render: (value: unknown, row: ClassListItem) =>
        `${row.studentCount || 0}/${row.capacity || '-'}`,
    },
    {
      key: 'id',
      label: 'Actions',
      render: () => (
        <Button variant="ghost" size="sm" className="text-primary-600">
          View Details
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Classes</h1>
          <p className="text-neutral-600 mt-1">Manage your school classes</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setIsAddModalOpen(true)} className="flex items-center gap-2">
            <Plus size={20} />
            Add Class
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardBody className="flex gap-4 items-end">
          <div className="flex-1">
            <Input
              placeholder="Search classes..."
              icon={<Search size={18} />}
              value={filters.search}
              onChange={(e) => handleSearch(e.target.value)}
            />
          </div>
          <div className="w-48">
            <Select
              placeholder="All Academic Years"
              options={
                academicYearsResponse?.items.map((ay: AcademicYear) => ({
                  value: ay.id,
                  label: ay.year,
                })) || []
              }
              value={filters.academicYear}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, academicYear: e.target.value, page: 1 }))
              }
            />
          </div>
        </CardBody>
      </Card>

      {/* Table */}
      <Table<ClassListItem>
        columns={columns}
        data={classes}
        keyExtractor={(row) => row.id}
        isLoading={isLoading}
        isEmpty={classes.length === 0}
        emptyMessage="No classes found"
        onRowClick={handleRowClick}
      />

      {/* Pagination */}
      {pagination.pages > 1 && (
        <div className="flex justify-center gap-2">
          <Button
            variant="secondary"
            disabled={filters.page === 1}
            onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
          >
            Previous
          </Button>
          <span className="px-4 py-2 text-sm text-neutral-600">
            Page {filters.page} of {pagination.pages}
          </span>
          <Button
            variant="secondary"
            disabled={filters.page >= pagination.pages}
            onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
          >
            Next
          </Button>
        </div>
      )}

      {/* Add Class Modal */}
      {isAdmin && (
        <Modal
          isOpen={isAddModalOpen}
          onClose={() => {
            setIsAddModalOpen(false)
            reset()
          }}
          title="Add New Class"
          size="lg"
        >
          <form onSubmit={handleAddClass} className="space-y-4">
            <Input
              label="Class Name"
              placeholder="Form 1A"
              required
              {...register('name', { required: 'Class name is required' })}
              error={errors.name?.message}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Level"
                placeholder="Form 1"
                required
                {...register('level', { required: 'Level is required' })}
                error={errors.level?.message}
              />
              <Input
                label="Stream"
                placeholder="A"
                {...register('stream')}
              />
            </div>

            <Select
              label="Academic Year"
              placeholder="Select academic year"
              options={
                academicYearsResponse?.items.map((ay: AcademicYear) => ({
                  value: ay.id,
                  label: ay.year,
                })) || []
              }
              required
              {...register('academicYearId', { required: 'Academic year is required' })}
              error={errors.academicYearId?.message}
            />

            <Select
              label="Class Teacher"
              placeholder="Select a teacher"
              options={
                teachersResponse?.items.map((t: TeacherListItem) => ({
                  value: t.id,
                  label: `${t.firstName} ${t.lastName}`,
                })) || []
              }
              {...register('classTeacherId')}
            />

            <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
              <Button
                variant="secondary"
                onClick={() => {
                  setIsAddModalOpen(false)
                  reset()
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                isLoading={createClassMutation.isPending}
              >
                Add Class
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Error display */}
      {error && (
        <div className="p-4 bg-danger-50 border border-danger-200 rounded-lg text-danger-800">
          Failed to load classes. Please try again.
        </div>
      )}
    </div>
  )
}

export default ClassesPage
