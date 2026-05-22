import React, { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Button from '@/components/common/Button'
import Table from '@/components/common/Table'
import Modal from '@/components/common/Modal'
import { financeApi, PaymentItem, studentsApi } from '@/services/api'

export default function StudentFeePage() {
  const { studentId } = useParams<{ studentId: string }>()
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false)
  const [selectedPayment, setSelectedPayment] = useState<PaymentItem | null>(null)

  const { data: studentData } = useQuery({
    queryKey: ['student', studentId],
    queryFn: () => studentsApi.getStudent(studentId || ''),
    enabled: !!studentId,
  })

  const { data: feeData } = useQuery({
    queryKey: ['studentFee', studentId],
    queryFn: () => studentsApi.getStudentFees(studentId || ''),
    enabled: !!studentId,
  })

  const { data: paymentsData } = useQuery({
    queryKey: ['studentPayments', studentId],
    queryFn: () => financeApi.getPayments({ studentId, limit: 100 }),
    enabled: !!studentId,
  })

  const student = studentData
  const feeAccount = feeData?.[0]
  const payments = paymentsData?.items || []

  const paymentColumns = [
    {
      key: 'paymentDate' as const,
      label: 'Date',
      render: (value: unknown) => new Date(String(value)).toLocaleDateString(),
    },
    {
      key: 'amount' as const,
      label: 'Amount',
      render: (value: unknown) => (
        <span className="font-semibold">KES {Number(value || 0).toLocaleString()}</span>
      ),
    },
    {
      key: 'paymentMethod' as const,
      label: 'Method',
    },
    {
      key: 'reference' as const,
      label: 'Reference',
    },
    {
      key: 'receiptNumber' as const,
      label: 'Receipt #',
      render: (value: unknown, row: PaymentItem) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setSelectedPayment(row)
            setIsReceiptModalOpen(true)
          }}
        >
          {String(value || 'View')}
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-neutral-900">
          {student?.firstName} {student?.lastName}
        </h1>
        <p className="text-neutral-600">
          {student?.currentClassId} • Admission: {student?.admissionNumber}
        </p>
      </div>

      {/* Fee Summary */}
      {feeAccount && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold">Fee Summary</h2>
          </CardHeader>
          <CardBody>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-sm font-medium text-neutral-600 mb-1">Expected</p>
                <p className="text-2xl font-bold">KES {feeAccount.amount?.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-600 mb-1">Discounts</p>
                <p className="text-2xl font-bold">KES 0</p>
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-600 mb-1">Paid</p>
                <p className="text-2xl font-bold text-success-600">KES {feeAccount.amountPaid?.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-600 mb-1">Balance</p>
                <p className="text-2xl font-bold text-danger-600">KES {feeAccount.balance.toLocaleString()}</p>
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Payments Table */}
      <Card>
        <CardHeader className="flex justify-between items-center">
          <h2 className="text-lg font-semibold">Payment History</h2>
          <Button size="sm">Record Payment</Button>
        </CardHeader>
        <CardBody>
          <Table<PaymentItem>
            columns={paymentColumns}
            data={payments}
            keyExtractor={(row) => row.id}
            isEmpty={payments.length === 0}
            emptyMessage="No payments recorded yet"
          />
        </CardBody>
      </Card>

      {/* Receipt Modal */}
      <Modal
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false)
          setSelectedPayment(null)
        }}
        title="Receipt"
        size="md"
      >
        {selectedPayment && (
          <div className="space-y-4">
            {/* Receipt Content */}
            <div className="border border-neutral-200 rounded-lg p-6 space-y-4 bg-neutral-50">
              <div className="text-center pb-4 border-b border-neutral-200">
                <p className="text-lg font-bold">RECEIPT</p>
                <p className="text-sm text-neutral-600">Receipt #{selectedPayment.receiptNumber}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-neutral-600">Student</p>
                  <p className="font-semibold">{student?.firstName} {student?.lastName}</p>
                </div>
                <div>
                  <p className="text-neutral-600">Date</p>
                  <p className="font-semibold">
                    {new Date(selectedPayment.paymentDate).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <p className="text-neutral-600">Amount</p>
                  <p className="font-semibold text-lg">KES {selectedPayment.amount}</p>
                </div>
                <div>
                  <p className="text-neutral-600">Method</p>
                  <p className="font-semibold">{selectedPayment.paymentMethod}</p>
                </div>
              </div>

              <div className="text-sm border-t border-neutral-200 pt-4">
                <p className="text-neutral-600">Reference</p>
                <p className="font-mono">{selectedPayment.reference}</p>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => {
                  setIsReceiptModalOpen(false)
                  setSelectedPayment(null)
                }}
              >
                Close
              </Button>
              <Button
                onClick={() => {
                  window.open(`/receipts/${selectedPayment.receiptNumber}/pdf`)
                }}
              >
                Download PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
