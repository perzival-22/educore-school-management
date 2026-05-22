import React, { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { teachersApi, TeacherListItem } from '@/services/api'
import { useAuth } from '@/hooks/useAuth'
import { Role } from '@/types'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Select from '@/components/common/Select'
import Modal from '@/components/common/Modal'
import Card from '@/components/common/Card'
import Table from '@/components/common/Table'
import { StatusBadge } from '@/components/common/Badge'

interface AddTeacherFormData {
  firstName: string
  lastName: string
  email: string
  phoneNumber?: string
  department?: string
  employeeId: string
}

interface TeachersFilters {
  search: string
  department: string
  page: number
  limit: number
}

const TeachersPage = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [filters, setFilters] = useState<TeachersFilters>({
    search: '',
    department: '',
    page: 1,
    limit: 10,
  })
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const { register, handleSubmit, reset, formState: { errors } } = useForm<AddTeacherFormData>()

  const isAdmin = [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN].includes(user?.role as Role)

  // Fetch teachers
  const {
    data: teachersResponse,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['teachers', filters],
    queryFn: () =>
      teachersApi.getTeachers({
        page: filters.page,
        limit: filters.limit,
        search: filters.search || undefined,
        status: undefined,
      }),
  })

  // Create teacher mutation
  const createTeacherMutation = useMutation({
    mutationFn: (data: AddTeacherFormData) => teachersApi.createTeacher(data),
    onSuccess: () => {
      reset()
      setIsAddModalOpen(false)
      refetch()
    },
  })

  const teachers = teachersResponse?.items || []
  const pagination = teachersResponse?.pagination || { page: 1, pages: 1, total: 0 }

  const handleAddTeacher = handleSubmit((data) => {
    createTeacherMutation.mutate(data)
  })

  const handleRowClick = (teacher: TeacherListItem) => {
    navigate(`/teachers/${teacher.id}`)
  }

  const handleSearch = (value: string) => {
    setFilters((prev) => ({ ...prev, search: value, page: 1 }))
  }

  const columns = [
    {
      key: 'employeeId',
      label: 'Staff ID',
      width: 'w-24',
    },
    {
      key: 'firstName',
      label: 'Name',
      render: (value: unknown, row: TeacherListItem) => `${row.firstName} ${row.lastName}`,
    },
    {
      key: 'email',
      label: 'Email',
    },
    {
      key: 'phoneNumber',
      label: 'Phone',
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
          <h1 className="text-3xl font-bold text-neutral-900">Teachers</h1>
          <p className="text-neutral-600 mt-1">Manage your school teachers</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setIsAddModalOpen(true)} className="flex items-center gap-2">
            <Plus size={20} />
            Add Teacher
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card>
        <div className="px-6 py-4 flex gap-4 items-end">
          <div className="flex-1">
            <Input
              placeholder="Search by name or staff ID..."
              icon={<Search size={18} />}
              value={filters.search}
              onChange={(e) => handleSearch(e.target.value)}
            />
          </div>
        </div>
      </Card>

      {/* Table */}
      <Table<TeacherListItem>
        columns={columns}
        data={teachers}
        keyExtractor={(row) => row.id}
        isLoading={isLoading}
        isEmpty={teachers.length === 0}
        emptyMessage="No teachers found"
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

      {/* Add Teacher Modal */}
      {isAdmin && (
        <Modal
          isOpen={isAddModalOpen}
          onClose={() => {
            setIsAddModalOpen(false)
            reset()
          }}
          title="Add New Teacher"
          size="lg"
        >
          <form onSubmit={handleAddTeacher} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="First Name"
                placeholder="John"
                required
                {...register('firstName', { required: 'First name is required' })}
                error={errors.firstName?.message}
              />
              <Input
                label="Last Name"
                placeholder="Doe"
                required
                {...register('lastName', { required: 'Last name is required' })}
                error={errors.lastName?.message}
              />
            </div>

            <Input
              label="Staff ID"
              placeholder="T001"
              required
              {...register('employeeId', { required: 'Staff ID is required' })}
              error={errors.employeeId?.message}
            />

            <Input
              label="Email"
              type="email"
              placeholder="john@example.com"
              required
              {...register('email', {
                required: 'Email is required',
                pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Invalid email' },
              })}
              error={errors.email?.message}
            />

            <Input
              label="Phone Number"
              placeholder="+254712345678"
              {...register('phoneNumber')}
            />

            <Input
              label="Department"
              placeholder="Science"
              {...register('department')}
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
                isLoading={createTeacherMutation.isPending}
              >
                Add Teacher
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Error display */}
      {error && (
        <div className="p-4 bg-danger-50 border border-danger-200 rounded-lg text-danger-800">
          Failed to load teachers. Please try again.
        </div>
      )}
    </div>
  )
}

export default TeachersPage
