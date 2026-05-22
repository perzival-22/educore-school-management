import React, { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { teachersApi, classesApi, ClassListItem } from '@/services/api'
import { useAuth } from '@/hooks/useAuth'
import { Role } from '@/types'
import Button from '@/components/common/Button'
import Card, { CardHeader, CardBody } from '@/components/common/Card'
import Modal from '@/components/common/Modal'
import Select from '@/components/common/Select'
import Table from '@/components/common/Table'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { useForm } from 'react-hook-form'

interface AssignmentFormData {
  classId: string
  subject: string
}

const TeacherDetailPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false)
  const { register, handleSubmit, reset, formState: { errors } } = useForm<AssignmentFormData>()

  const isAdmin = [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN].includes(user?.role as Role)

  // Fetch teacher
  const {
    data: teacherResponse,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['teacher', id],
    queryFn: () => teachersApi.getTeacher(id!),
    enabled: !!id,
  })

  // Fetch classes for assignment
  const { data: classesResponse } = useQuery({
    queryKey: ['classes-for-assignment'],
    queryFn: () => classesApi.getClasses({ limit: 100 }),
    enabled: isAssignmentModalOpen,
  })

  // Assign class mutation
  const assignmentMutation = useMutation({
    mutationFn: (data: AssignmentFormData) =>
      // This would call an API to create class assignment
      Promise.resolve({}),
    onSuccess: () => {
      reset()
      setIsAssignmentModalOpen(false)
    },
  })

  const teacher = teacherResponse

  if (isLoading) {
    return <LoadingSpinner fullScreen />
  }

  if (error || !teacher) {
    return (
      <div className="text-center py-8">
        <p className="text-neutral-600">Teacher not found</p>
        <Button onClick={() => navigate('/teachers')} className="mt-4">
          Back to Teachers
        </Button>
      </div>
    )
  }

  const classColumns = [
    {
      key: 'id',
      label: 'Class',
      render: (value: unknown, row: any) => row.class?.name || '-',
    },
    {
      key: 'subject',
      label: 'Subject',
      render: (value: unknown, row: any) => row.subject?.name || '-',
    },
    {
      key: 'academicYear',
      label: 'Academic Year',
    },
  ]

  const mockClasses: any[] = []

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-neutral-600">
        <button
          onClick={() => navigate('/teachers')}
          className="hover:text-primary-600 flex items-center gap-1"
        >
          <ArrowLeft size={16} />
          Teachers
        </button>
        <span>/</span>
        <span className="text-neutral-900 font-medium">{teacher.firstName} {teacher.lastName}</span>
      </div>

      {/* Teacher Info Card */}
      <Card>
        <CardHeader>
          <h1 className="text-2xl font-bold text-neutral-900">
            {teacher.firstName} {teacher.lastName}
          </h1>
        </CardHeader>
        <CardBody className="grid grid-cols-2 gap-6">
          <div>
            <p className="text-sm text-neutral-600 mb-1">Staff ID</p>
            <p className="font-medium text-neutral-900">{teacher.employeeId}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600 mb-1">Employment Status</p>
            <p className="font-medium text-neutral-900">
              {teacher.status.replace(/_/g, ' ')}
            </p>
          </div>
          <div>
            <p className="text-sm text-neutral-600 mb-1">Email</p>
            <p className="font-medium text-neutral-900">{teacher.email}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600 mb-1">Phone</p>
            <p className="font-medium text-neutral-900">{teacher.phoneNumber || '-'}</p>
          </div>
          <div>
            <p className="text-sm text-neutral-600 mb-1">Hire Date</p>
            <p className="font-medium text-neutral-900">
              {new Date(teacher.hireDate).toLocaleDateString()}
            </p>
          </div>
          {teacher.departmentId && (
            <div>
              <p className="text-sm text-neutral-600 mb-1">Department</p>
              <p className="font-medium text-neutral-900">{teacher.departmentId}</p>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Class Assignments */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-neutral-900">Class Assignments</h2>
          {isAdmin && (
            <Button
              size="sm"
              onClick={() => setIsAssignmentModalOpen(true)}
              className="flex items-center gap-2"
            >
              <Plus size={16} />
              Add Assignment
            </Button>
          )}
        </div>
        <Table<any>
          columns={classColumns}
          data={mockClasses}
          keyExtractor={(row) => row.id}
          isEmpty={mockClasses.length === 0}
          emptyMessage="No class assignments yet"
        />
      </div>

      {/* Assignment Modal */}
      {isAdmin && (
        <Modal
          isOpen={isAssignmentModalOpen}
          onClose={() => {
            setIsAssignmentModalOpen(false)
            reset()
          }}
          title="Add Class Assignment"
        >
          <form
            onSubmit={handleSubmit((data) => {
              assignmentMutation.mutate(data)
            })}
            className="space-y-4"
          >
            <Select
              label="Class"
              placeholder="Select a class"
              options={
                classesResponse?.items.map((c: ClassListItem) => ({
                  value: c.id,
                  label: c.name,
                })) || []
              }
              required
              {...register('classId', { required: 'Class is required' })}
              error={errors.classId?.message}
            />

            <input
              type="text"
              placeholder="Subject"
              {...register('subject', { required: 'Subject is required' })}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md"
            />

            <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
              <Button
                variant="secondary"
                onClick={() => {
                  setIsAssignmentModalOpen(false)
                  reset()
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                isLoading={assignmentMutation.isPending}
              >
                Add Assignment
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

export default TeacherDetailPage
