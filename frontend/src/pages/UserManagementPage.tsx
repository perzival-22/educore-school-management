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
import { usersApi } from '@/services/api'
import { User, Role } from '@/types'

const userSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email'),
  role: z.enum([
    Role.SUPER_ADMIN,
    Role.SCHOOL_ADMIN,
    Role.REGISTRAR,
    Role.BURSAR,
    Role.TEACHER,
    Role.HEAD_OF_DEPARTMENT,
    Role.PARENT,
  ]),
})

type UserForm = z.infer<typeof userSchema>

export default function UserManagementPage() {
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [selectedRole, setSelectedRole] = useState<string>('')
  const [selectedUser, setSelectedUser] = useState<User | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<UserForm>({
    resolver: zodResolver(userSchema),
  })

  const { data: usersData, isLoading } = useQuery({
    queryKey: ['users', page, searchTerm, selectedRole],
    queryFn: () =>
      usersApi.getUsers({
        page,
        limit: 10,
        search: searchTerm || undefined,
        role: selectedRole || undefined,
      }),
  })

  const createUserMutation = useMutation({
    mutationFn: (data: UserForm) => usersApi.createUser(data),
    onSuccess: () => {
      alert('User created successfully')
      reset()
      setIsModalOpen(false)
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const resetPasswordMutation = useMutation({
    mutationFn: (userId: string) => usersApi.updateUser(userId, { passwordReset: true }),
    onSuccess: () => {
      alert('Password reset email sent')
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const deactivateUserMutation = useMutation({
    mutationFn: (userId: string) => usersApi.updateUser(userId, { isActive: false }),
    onSuccess: () => {
      alert('User deactivated successfully')
      setSelectedUser(null)
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const users = usersData?.items || []
  const pagination = usersData?.pagination || { page: 1, pages: 1 }

  const columns = [
    {
      key: 'firstName' as const,
      label: 'Name',
      render: (value: unknown, row: User) => `${row.firstName} ${row.lastName}`,
      width: 'w-32',
    },
    {
      key: 'email' as const,
      label: 'Email',
      width: 'w-40',
    },
    {
      key: 'role' as const,
      label: 'Role',
      render: (value: unknown) => <Badge variant="info" size="sm">{String(value).replace(/_/g, ' ')}</Badge>,
    },
    {
      key: 'isActive' as const,
      label: 'Status',
      render: (value: unknown) => (
        <Badge variant={value ? 'success' : 'danger'} size="sm">
          {value ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'updatedAt' as const,
      label: 'Last Login',
      render: (value: unknown) => {
        const date = new Date(String(value))
        const now = new Date()
        const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24))
        return diffDays === 0 ? 'Today' : `${diffDays} days ago`
      },
    },
    {
      key: 'id' as const,
      label: 'Actions',
      render: (value: unknown, row: User) => (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setSelectedUser(row)}
          >
            Manage
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">User Management</h1>
          <p className="text-neutral-600">Manage system users and permissions</p>
        </div>
        <Button onClick={() => setIsModalOpen(true)}>Add User</Button>
      </div>

      {/* Filters */}
      <Card>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              placeholder="Search by name or email..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setPage(1)
              }}
            />

            <select
              value={selectedRole}
              onChange={(e) => {
                setSelectedRole(e.target.value)
                setPage(1)
              }}
              className="px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">All Roles</option>
              <option value="SUPER_ADMIN">Super Admin</option>
              <option value="SCHOOL_ADMIN">School Admin</option>
              <option value="REGISTRAR">Registrar</option>
              <option value="BURSAR">Bursar</option>
              <option value="TEACHER">Teacher</option>
              <option value="HEAD_OF_DEPARTMENT">Head of Department</option>
              <option value="PARENT">Parent</option>
            </select>
          </div>
        </CardBody>
      </Card>

      {/* Users Table */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Users</h2>
        </CardHeader>
        <CardBody>
          <Table
            columns={columns}
            data={users}
            keyExtractor={(row) => row.id}
            isLoading={isLoading}
            isEmpty={users.length === 0}
            emptyMessage="No users found"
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

      {/* Add User Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          reset()
        }}
        title="Add User"
        size="md"
      >
        <form onSubmit={handleSubmit((data) => createUserMutation.mutate(data))} className="space-y-4">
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

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Role</label>
            <select
              {...register('role')}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">Select a role</option>
              <option value="SUPER_ADMIN">Super Admin</option>
              <option value="SCHOOL_ADMIN">School Admin</option>
              <option value="REGISTRAR">Registrar</option>
              <option value="BURSAR">Bursar</option>
              <option value="TEACHER">Teacher</option>
              <option value="HEAD_OF_DEPARTMENT">Head of Department</option>
              <option value="PARENT">Parent</option>
            </select>
            {errors.role && <p className="text-sm text-danger-600 mt-1">{errors.role.message}</p>}
          </div>

          <p className="text-sm text-neutral-600 bg-neutral-50 p-3 rounded">
            A temporary password will be sent to the email address provided.
          </p>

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
            <Button type="submit" isLoading={createUserMutation.isPending}>
              Create User
            </Button>
          </div>
        </form>
      </Modal>

      {/* User Management Modal */}
      <Modal
        isOpen={!!selectedUser}
        onClose={() => setSelectedUser(null)}
        title="Manage User"
        size="md"
      >
        {selectedUser && (
          <div className="space-y-4">
            <div className="bg-neutral-50 p-4 rounded-lg space-y-2">
              <div>
                <p className="text-sm font-medium text-neutral-600">Name</p>
                <p className="font-semibold">{selectedUser.firstName} {selectedUser.lastName}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-600">Email</p>
                <p className="font-semibold">{selectedUser.email}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-600">Role</p>
                <p className="font-semibold">{selectedUser.role.replace(/_/g, ' ')}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-600">Status</p>
                <Badge variant={selectedUser.isActive ? 'success' : 'danger'} size="sm">
                  {selectedUser.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>
            </div>

            <div className="border-t border-neutral-200 pt-4 space-y-3">
              <p className="text-sm font-medium text-neutral-900">Actions</p>

              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  resetPasswordMutation.mutate(selectedUser.id)
                  setSelectedUser(null)
                }}
                isLoading={resetPasswordMutation.isPending}
              >
                Send Password Reset Email
              </Button>

              {selectedUser.isActive && (
                <Button
                  variant="danger"
                  className="w-full"
                  onClick={() => {
                    if (confirm('Are you sure you want to deactivate this user?')) {
                      deactivateUserMutation.mutate(selectedUser.id)
                    }
                  }}
                  isLoading={deactivateUserMutation.isPending}
                >
                  Deactivate User
                </Button>
              )}
            </div>

            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setSelectedUser(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
