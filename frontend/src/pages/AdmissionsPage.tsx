import React, { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Button from '@/components/common/Button'
import Table from '@/components/common/Table'
import Modal from '@/components/common/Modal'
import Input from '@/components/common/Input'
import Badge, { StatusBadge } from '@/components/common/Badge'
import { admissionsApi } from '@/services/api'
import { AdmissionStatus, Gender } from '@/types'

const admissionSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
  phoneNumber: z.string().min(1, 'Phone is required'),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  gender: z.nativeEnum(Gender),
  parentName: z.string().min(1, 'Parent name is required'),
  parentEmail: z.string().email('Invalid email'),
  parentPhoneNumber: z.string().min(1, 'Phone is required'),
  appliedClass: z.string().min(1, 'Class is required'),
})

type AdmissionForm = z.infer<typeof admissionSchema>

interface Admission {
  id: string
  firstName: string
  lastName: string
  email: string
  appliedClass: string
  status: AdmissionStatus
  createdAt: string
  parentName: string
}

export default function AdmissionsPage() {
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [page, setPage] = useState(1)

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<AdmissionForm>({
    resolver: zodResolver(admissionSchema),
  })

  const { data: admissionsData, isLoading } = useQuery({
    queryKey: ['admissions', page],
    queryFn: () => admissionsApi.getAdmissions({ page, limit: 10 }),
  })

  const createAdmissionMutation = useMutation({
    mutationFn: (data: AdmissionForm) => admissionsApi.createAdmission(data),
    onSuccess: () => {
      alert('Admission created successfully')
      reset()
      setIsModalOpen(false)
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const updateStatusMutation = useMutation({
    mutationFn: (data: { admissionId: string; status: AdmissionStatus }) =>
      admissionsApi.updateAdmission(data.admissionId, { status: data.status }),
    onSuccess: () => {
      alert('Status updated successfully')
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const admissions = admissionsData?.items || []
  const pagination = admissionsData?.pagination || { page: 1, pages: 1 }

  // Calculate pipeline stats
  const stats = {
    inquiry: admissions.filter((a) => a.status === 'PENDING').length,
    pending: admissions.filter((a) => a.status === 'UNDER_REVIEW').length,
    approved: admissions.filter((a) => a.status === 'ACCEPTED').length,
    enrolled: admissions.filter((a) => a.status === 'ENROLLED').length,
  }

  const columns = [
    {
      key: 'firstName' as const,
      label: 'Name',
      render: (value: unknown, row: Admission) => `${row.firstName} ${row.lastName}`,
      width: 'w-32',
    },
    {
      key: 'parentName' as const,
      label: 'Guardian',
      width: 'w-32',
    },
    {
      key: 'appliedClass' as const,
      label: 'Class Applied',
    },
    {
      key: 'status' as const,
      label: 'Status',
      render: (value: unknown) => <StatusBadge status={String(value)} size="sm" />,
    },
    {
      key: 'createdAt' as const,
      label: 'Date',
      render: (value: unknown) => new Date(String(value)).toLocaleDateString(),
    },
    {
      key: 'id' as const,
      label: 'Actions',
      render: (value: unknown, row: Admission) => (
        <div className="space-x-2 flex">
          {row.status === 'PENDING' && (
            <Button
              size="sm"
              variant="secondary"
                  onClick={() =>
                    updateStatusMutation.mutate({
                      admissionId: row.id,
                      status: AdmissionStatus.UNDER_REVIEW,
                    })
                  }
            >
              Review
            </Button>
          )}
          {row.status === 'UNDER_REVIEW' && (
            <Button
              size="sm"
                  onClick={() =>
                    updateStatusMutation.mutate({
                      admissionId: row.id,
                      status: AdmissionStatus.ACCEPTED,
                    })
                  }
            >
              Approve
            </Button>
          )}
          {row.status === 'ACCEPTED' && (
            <Button
              size="sm"
                  onClick={() =>
                    updateStatusMutation.mutate({
                      admissionId: row.id,
                      status: AdmissionStatus.ENROLLED,
                    })
                  }
            >
              Enroll
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Admissions Pipeline</h1>
          <p className="text-neutral-600">Manage student admissions and enrollment</p>
        </div>
        <Button onClick={() => setIsModalOpen(true)}>New Admission</Button>
      </div>

      {/* Pipeline Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Inquiry</p>
            <p className="text-3xl font-bold text-neutral-900">{stats.inquiry}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Under Review</p>
            <p className="text-3xl font-bold text-warning-600">{stats.pending}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Approved</p>
            <p className="text-3xl font-bold text-primary-600">{stats.approved}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Enrolled</p>
            <p className="text-3xl font-bold text-success-600">{stats.enrolled}</p>
          </CardBody>
        </Card>
      </div>

      {/* Admissions Table */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Admissions</h2>
        </CardHeader>
        <CardBody>
          <Table
            columns={columns}
            data={admissions}
            keyExtractor={(row) => row.id}
            isLoading={isLoading}
            isEmpty={admissions.length === 0}
            emptyMessage="No admissions found"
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
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* New Admission Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          reset()
        }}
        title="New Admission"
        size="lg"
      >
        <form onSubmit={handleSubmit((data) => createAdmissionMutation.mutate(data))} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="First Name"
              {...register('firstName')}
              error={errors.firstName?.message}
            />
            <Input
              label="Last Name"
              {...register('lastName')}
              error={errors.lastName?.message}
            />
          </div>

          <Input
            label="Email"
            type="email"
            {...register('email')}
            error={errors.email?.message}
          />

          <Input
            label="Phone Number"
            {...register('phoneNumber')}
            error={errors.phoneNumber?.message}
          />

          <Input
            label="Date of Birth"
            type="date"
            {...register('dateOfBirth')}
            error={errors.dateOfBirth?.message}
          />

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Gender</label>
            <select
              {...register('gender')}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">Select gender</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
            {errors.gender && <p className="text-sm text-danger-600 mt-1">{errors.gender.message}</p>}
          </div>

          <div className="border-t border-neutral-200 pt-4 mt-4">
            <h3 className="font-semibold text-neutral-900 mb-3">Parent/Guardian Information</h3>

            <Input
              label="Parent Name"
              {...register('parentName')}
              error={errors.parentName?.message}
            />

            <Input
              label="Parent Email"
              type="email"
              {...register('parentEmail')}
              error={errors.parentEmail?.message}
            />

            <Input
              label="Parent Phone Number"
              {...register('parentPhoneNumber')}
              error={errors.parentPhoneNumber?.message}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Class Applied</label>
            <select
              {...register('appliedClass')}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">Select class</option>
              <option value="form-1">Form 1</option>
              <option value="form-2">Form 2</option>
              <option value="form-3">Form 3</option>
            </select>
            {errors.appliedClass && (
              <p className="text-sm text-danger-600 mt-1">{errors.appliedClass.message}</p>
            )}
          </div>

          <div className="flex justify-end gap-3 mt-6">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsModalOpen(false)
                reset()
              }}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={createAdmissionMutation.isPending}>
              Create Admission
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
