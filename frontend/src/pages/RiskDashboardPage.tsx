import React, { useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Button from '@/components/common/Button'
import Table from '@/components/common/Table'
import Modal from '@/components/common/Modal'
import Badge from '@/components/common/Badge'
import { riskApi, RiskFlagItem } from '@/services/api'
import { RiskLevel } from '@/types'

export default function RiskDashboardPage() {
  const [selectedSeverity, setSelectedSeverity] = useState<string>('')
  const [selectedReviewed, setSelectedReviewed] = useState<string>('')
  const [page, setPage] = useState(1)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedRisk, setSelectedRisk] = useState<RiskFlagItem | null>(null)
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false)

  const { register: registerReview, handleSubmit: handleReviewSubmit, reset: resetReview } = useForm({
    defaultValues: { notes: '' },
  })

  const { data: riskData, isLoading } = useQuery({
    queryKey: ['risks', page, selectedSeverity, selectedReviewed],
    queryFn: () =>
      riskApi.getRiskFlags({
        page,
        limit: 10,
        level: selectedSeverity || undefined,
        resolved: selectedReviewed !== '' ? selectedReviewed === 'true' : undefined,
      }),
  })

  const runEvaluationMutation = useMutation({
    mutationFn: () => riskApi.evaluateRisk(),
    onSuccess: () => {
      alert('Risk evaluation completed successfully')
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const updateRiskMutation = useMutation({
    mutationFn: (data: { riskId: string; notes: string }) =>
      riskApi.reviewRiskFlag(data.riskId, {
        resolvedAt: new Date().toISOString(),
        remarks: data.notes,
      }),
    onSuccess: () => {
      alert('Risk marked as reviewed')
      setIsReviewModalOpen(false)
      resetReview()
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const risks = riskData?.items || []
  const pagination = riskData?.pagination || { page: 1, pages: 1 }

  // Calculate stats
  const stats = {
    critical: risks.filter((r) => r.level === RiskLevel.CRITICAL).length,
    high: risks.filter((r) => r.level === RiskLevel.HIGH).length,
    medium: risks.filter((r) => r.level === RiskLevel.MEDIUM).length,
    low: risks.filter((r) => r.level === RiskLevel.LOW).length,
  }

  const getRiskColor = (level: string) => {
    switch (level) {
      case RiskLevel.CRITICAL:
        return 'danger'
      case RiskLevel.HIGH:
        return 'warning'
      case RiskLevel.MEDIUM:
        return 'info'
      case RiskLevel.LOW:
        return 'success'
      default:
        return 'neutral'
    }
  }

  const columns = [
    {
      key: 'studentName' as const,
      label: 'Student Name',
      width: 'w-32',
    },
    {
      key: 'className' as const,
      label: 'Class',
    },
    {
      key: 'description' as const,
      label: 'Reason',
      width: 'w-40',
      render: (value: unknown) => <span className="truncate">{String(value ?? '')}</span>,
    },
    {
      key: 'level' as const,
      label: 'Severity',
      render: (value: unknown) => (
        <Badge variant={getRiskColor(String(value)) as 'danger' | 'warning' | 'info' | 'success' | 'neutral'} size="sm">
          {String(value).replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'createdAt' as const,
      label: 'Date',
      render: (value: unknown) => new Date(String(value)).toLocaleDateString(),
    },
    {
      key: 'isReviewed' as const,
      label: 'Status',
      render: (value: unknown) => (
        <Badge variant={value ? 'success' : 'warning'} size="sm">
          {value ? 'Reviewed' : 'Pending Review'}
        </Badge>
      ),
    },
    {
      key: 'id' as const,
      label: 'Actions',
      render: (value: unknown, row: RiskFlagItem) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setSelectedRisk(row)
            setIsReviewModalOpen(true)
          }}
        >
          Review
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-neutral-900">Risk Dashboard</h1>
          <p className="text-neutral-600">Monitor and manage student risk flags</p>
        </div>
        <Button onClick={() => runEvaluationMutation.mutate()} isLoading={runEvaluationMutation.isPending}>
          Run Evaluation
        </Button>
      </div>

      {/* Risk Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Critical</p>
            <p className="text-3xl font-bold text-danger-600">{stats.critical}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">High</p>
            <p className="text-3xl font-bold text-warning-600">{stats.high}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Medium</p>
            <p className="text-3xl font-bold text-primary-600">{stats.medium}</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="text-center">
            <p className="text-sm font-medium text-neutral-600 mb-2">Low</p>
            <p className="text-3xl font-bold text-success-600">{stats.low}</p>
          </CardBody>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <select
              value={selectedSeverity}
              onChange={(e) => {
                setSelectedSeverity(e.target.value)
                setPage(1)
              }}
              className="px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">All Severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>

            <select
              value={selectedReviewed}
              onChange={(e) => {
                setSelectedReviewed(e.target.value)
                setPage(1)
              }}
              className="px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">All Status</option>
              <option value="false">Pending Review</option>
              <option value="true">Reviewed</option>
            </select>
          </div>
        </CardBody>
      </Card>

      {/* Risk Flags Table */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">Risk Flags</h2>
        </CardHeader>
        <CardBody>
          <Table
            columns={columns}
            data={risks}
            keyExtractor={(row) => row.id}
            isLoading={isLoading}
            isEmpty={risks.length === 0}
            emptyMessage="No risk flags found"
            onRowClick={(row) => {
              setSelectedRisk(row)
              setIsModalOpen(true)
            }}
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

      {/* Risk Detail Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setSelectedRisk(null)
        }}
        title="Risk Flag Details"
        size="md"
      >
        {selectedRisk && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm font-medium text-neutral-600">Student</p>
                <p className="font-semibold">{selectedRisk.studentName}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-600">Class</p>
                <p className="font-semibold">{selectedRisk.className}</p>
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-neutral-600 mb-1">Severity</p>
              <Badge variant={getRiskColor(selectedRisk.level) as 'danger' | 'warning' | 'info' | 'success' | 'neutral'}>
                {selectedRisk.level.replace(/_/g, ' ')}
              </Badge>
            </div>

            <div>
              <p className="text-sm font-medium text-neutral-600 mb-1">Category</p>
              <p className="text-neutral-700">{selectedRisk.category.replace(/_/g, ' ')}</p>
            </div>

            <div>
              <p className="text-sm font-medium text-neutral-600 mb-1">Description</p>
              <p className="text-neutral-700">{selectedRisk.description}</p>
            </div>

            <div>
              <p className="text-sm font-medium text-neutral-600 mb-1">Flagged On</p>
              <p className="text-neutral-700">{new Date(selectedRisk.createdAt).toLocaleDateString()}</p>
            </div>

            {selectedRisk.resolvedAt && (
              <div className="bg-success-50 border border-success-200 rounded p-3">
                <p className="text-sm font-medium text-success-900">Status: Resolved</p>
                <p className="text-sm text-success-700">
                  {new Date(selectedRisk.resolvedAt).toLocaleDateString()}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-3 mt-6">
              <Button
                variant="secondary"
                onClick={() => {
                  setIsModalOpen(false)
                  setSelectedRisk(null)
                }}
              >
                Close
              </Button>
              {!selectedRisk.resolvedAt && (
                <Button
                  onClick={() => {
                    setIsModalOpen(false)
                    setIsReviewModalOpen(true)
                  }}
                >
                  Mark Reviewed
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Mark Reviewed Modal */}
      <Modal
        isOpen={isReviewModalOpen}
        onClose={() => {
          setIsReviewModalOpen(false)
          resetReview()
        }}
        title="Mark as Reviewed"
        size="md"
      >
        {selectedRisk && (
          <form
            onSubmit={handleReviewSubmit((data) =>
              updateRiskMutation.mutate({
                riskId: selectedRisk.id,
                notes: data.notes,
              })
            )}
            className="space-y-4"
          >
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-1.5">
                Review Notes
              </label>
              <textarea
                {...registerReview('notes')}
                rows={4}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder="Add your review notes here..."
              />
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setIsReviewModalOpen(false)
                  resetReview()
                }}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={updateRiskMutation.isPending}>
                Mark Reviewed
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
