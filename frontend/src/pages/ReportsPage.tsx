import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Button from '@/components/common/Button'
import Table from '@/components/common/Table'
import Input from '@/components/common/Input'
import { reportsApi } from '@/lib/api'

export default function ReportsPage() {
  const [selectedReport, setSelectedReport] = useState<string>('')
  const [dateRange, setDateRange] = useState({ start: '', end: '' })
  const [selectedClass, setSelectedClass] = useState<string>('')
  const [selectedTerm, setSelectedTerm] = useState<number>(1)

  const { data: reportData, isLoading } = useQuery({
    queryKey: ['report', selectedReport, dateRange, selectedClass, selectedTerm],
    queryFn: () => {
      const filters = {
        startDate: dateRange.start,
        endDate: dateRange.end,
        classId: selectedClass || undefined,
        term: selectedReport === 'grades' ? selectedTerm : undefined,
      }

      switch (selectedReport) {
        case 'attendance':
          return reportsApi.attendance(filters)
        case 'finance':
          return reportsApi.finance(filters)
        case 'grades':
          return reportsApi.grades(filters)
        default:
          return null
      }
    },
    enabled: !!selectedReport,
  })

  const reports = [
    {
      id: 'attendance',
      name: 'Attendance Report',
      description: 'View attendance records by class and date range',
      icon: '📋',
    },
    {
      id: 'finance',
      name: 'Finance Report',
      description: 'View fee collections and payments',
      icon: '💰',
    },
    {
      id: 'grades',
      name: 'Grades Report',
      description: 'View grades by class and term',
      icon: '📊',
    },
    {
      id: 'admissions',
      name: 'Admissions Report',
      description: 'View admission statistics',
      icon: '🎓',
    },
  ]

  const getColumns = () => {
    if (!reportData?.data?.data) return []

    const firstItem = reportData.data.data[0]
    if (!firstItem) return []

    return Object.keys(firstItem).map((key) => ({
      key: key as any,
      label: key.replace(/([A-Z])/g, ' $1').trim(),
    }))
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-neutral-900">Reports</h1>
        <p className="text-neutral-600">Generate and export school reports</p>
      </div>

      {/* Report Selection */}
      {!selectedReport ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reports.map((report) => (
            <Card
              key={report.id}
              className="cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => setSelectedReport(report.id)}
            >
              <CardBody className="space-y-3">
                <div className="text-3xl">{report.icon}</div>
                <div>
                  <h3 className="font-semibold text-neutral-900">{report.name}</h3>
                  <p className="text-sm text-neutral-600">{report.description}</p>
                </div>
                <Button variant="secondary" size="sm" className="w-full">
                  Generate Report
                </Button>
              </CardBody>
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* Report Parameters */}
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-semibold">
                  {reports.find((r) => r.id === selectedReport)?.name}
                </h2>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedReport('')
                    setDateRange({ start: '', end: '' })
                    setSelectedClass('')
                  }}
                >
                  Back
                </Button>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Input
                  label="Start Date"
                  type="date"
                  value={dateRange.start}
                  onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                />

                <Input
                  label="End Date"
                  type="date"
                  value={dateRange.end}
                  onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                />

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Class
                  </label>
                  <select
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="">All Classes</option>
                    <option value="form-1">Form 1</option>
                    <option value="form-2">Form 2</option>
                    <option value="form-3">Form 3</option>
                  </select>
                </div>

                {selectedReport === 'grades' && (
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">
                      Term
                    </label>
                    <select
                      value={selectedTerm}
                      onChange={(e) => setSelectedTerm(parseInt(e.target.value))}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      <option value="1">Term 1</option>
                      <option value="2">Term 2</option>
                      <option value="3">Term 3</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <Button disabled={!dateRange.start || !dateRange.end}>
                  Generate Report
                </Button>
              </div>
            </CardBody>
          </Card>

          {/* Report Data */}
          {reportData && (
            <Card>
              <CardHeader className="flex justify-between items-center">
                <h2 className="text-lg font-semibold">Report Results</h2>
                <Button variant="secondary" size="sm">
                  Export CSV
                </Button>
              </CardHeader>
              <CardBody>
                {reportData.data?.data && reportData.data.data.length > 0 ? (
                  <Table
                    columns={getColumns()}
                    data={reportData.data.data}
                    keyExtractor={(row, index) => index.toString()}
                    isEmpty={reportData.data.data.length === 0}
                  />
                ) : (
                  <div className="text-center text-neutral-500 py-12">
                    No data available for the selected criteria
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
