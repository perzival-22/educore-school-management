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
import { StatusBadge } from '@/components/common/Badge'
import { financeApi, FinanceAccountItem } from '@/services/api'

const paymentSchema = z.object({
  feeAccountId: z.string().min(1, 'Fee account is required'),
  amount: z.number().min(0.01, 'Amount must be greater than 0'),
  paymentMethod: z.string().min(1, 'Payment method is required'),
  reference: z.string().min(1, 'Reference is required'),
  notes: z.string().optional(),
})

type PaymentForm = z.infer<typeof paymentSchema>

export default function FinancePage() {
  const [page, setPage] = useState(1)
  const [selectedClass, setSelectedClass] = useState<string>('')
  const [selectedStatus, setSelectedStatus] = useState<string>('')
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<PaymentForm>({
    resolver: zodResolver(paymentSchema),
  })

  const { data: feesData, isLoading: feesLoading } = useQuery({
    queryKey: ['fees', page, selectedClass, selectedStatus, searchTerm],
    queryFn: () =>
      financeApi.getAccounts({
        page,
        limit: 10,
        classId: selectedClass || undefined,
        status: selectedStatus || undefined,
        search: searchTerm || undefined,
      }),
  })

  const createPaymentMutation = useMutation({
    mutationFn: (data: PaymentForm) =>
      financeApi.recordPayment({
        studentFeeAccountId: data.feeAccountId,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        reference: data.reference,
        notes: data.notes,
      }),
    onSuccess: () => {
      alert('Payment recorded successfully')
      reset()
      setIsPaymentModalOpen(false)
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const feeAccounts = feesData?.items || []
  const pagination = feesData?.pagination || { page: 1, pages: 1 }

  // Calculate summary stats
  const stats = {
    totalExpected: feeAccounts.reduce((sum, acc) => sum + acc.amount, 0),
    totalCollected: feeAccounts.reduce((sum, acc) => sum + acc.amountPaid, 0),
    totalOutstanding: feeAccounts.reduce((sum, acc) => sum + acc.balance, 0),
    collectionRate: 0,
  }

  stats.collectionRate =
    stats.totalExpected > 0 ? (stats.totalCollected / stats.totalExpected) * 100 : 0

  const columns = [
    {
      key: 'studentName' as const,
      label: 'Student Name',
      width: 'w-32',
    },
    {
      key: 'className' as const,
      label: 'Class',
      width: 'w-20',
    },
    {
      key: 'amount' as const,
      label: 'Expected',
      render: (value: unknown) => `KES ${Number(value || 0).toLocaleString()}`,
    },
    {
      key: 'amountPaid' as const,
      label: 'Paid',
      render: (value: unknown) => (
        <span className="text-success-600 font-semibold">
          KES {Number(value || 0).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'balance' as const,
      label: 'Balance',
      render: (value: unknown) => (
        <span className="text-danger-600 font-semibold">
          KES {Number(value || 0).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status' as const,
      label: 'Status',
      render: (value: unknown) => <StatusBadge status={String(value)} size="sm" />,
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-neutral-900">Finance Management</h1>
        <p className="text-neutral-600">Track and manage student fees and payments</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Total Expected</p>
            <p className="text-2xl font-bold text-neutral-900">KES {stats.totalExpected.toLocaleString()}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Total Collected</p>
            <p className="text-2xl font-bold text-success-600">KES {stats.totalCollected.toLocaleString()}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Outstanding</p>
            <p className="text-2xl font-bold text-danger-600">KES {stats.totalOutstanding.toLocaleString()}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Collection Rate</p>
            <p className="text-2xl font-bold text-primary-600">{stats.collectionRate.toFixed(1)}%</p>
          </CardBody>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Input
              placeholder="Search student name..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setPage(1)
              }}
            />

            <select
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value)
                setPage(1)
              }}
              className="px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">All Classes</option>
              <option value="form-1">Form 1</option>
              <option value="form-2">Form 2</option>
              <option value="form-3">Form 3</option>
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value)
                setPage(1)
              }}
              className="px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">All Statuses</option>
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partial</option>
              <option value="PENDING">Pending</option>
              <option value="OVERDUE">Overdue</option>
            </select>

            <div className="flex justify-end">
              <Button onClick={() => setIsPaymentModalOpen(true)}>
                Record Payment
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Fee Accounts Table */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Student Fee Accounts</h2>
        </CardHeader>
        <CardBody>
          <Table
            columns={columns}
            data={feeAccounts}
            keyExtractor={(row) => row.id}
            isLoading={feesLoading}
            isEmpty={feeAccounts.length === 0}
            emptyMessage="No fee accounts found"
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

          {/* Export Button */}
          <div className="mt-6 flex justify-end">
            <Button variant="secondary" size="sm">
              Export CSV
            </Button>
          </div>
        </CardBody>
      </Card>

      {/* Record Payment Modal */}
      <Modal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false)
          reset()
        }}
        title="Record Payment"
        size="md"
      >
        <form onSubmit={handleSubmit((data) => createPaymentMutation.mutate(data))} className="space-y-4">
          <Input label="Fee Account ID" {...register('feeAccountId')} error={errors.feeAccountId?.message} />

          <Input
            label="Amount (KES)"
            type="number"
            step="0.01"
            {...register('amount', { valueAsNumber: true })}
            error={errors.amount?.message}
          />

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Payment Method
            </label>
            <select
              {...register('paymentMethod')}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">Select method</option>
              <option value="CASH">Cash</option>
              <option value="CHEQUE">Cheque</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="MOBILE_MONEY">Mobile Money</option>
            </select>
            {errors.paymentMethod && (
              <p className="text-sm text-danger-600 mt-1">{errors.paymentMethod.message}</p>
            )}
          </div>

          <Input
            label="Reference Number"
            {...register('reference')}
            error={errors.reference?.message}
          />

          <Input
            label="Notes"
            {...register('notes')}
            error={errors.notes?.message}
          />

          <div className="flex justify-end gap-3 mt-6">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsPaymentModalOpen(false)
                reset()
              }}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={createPaymentMutation.isPending}>
              Record Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
