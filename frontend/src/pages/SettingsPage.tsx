import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation } from '@tanstack/react-query'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'

const schoolSettingsSchema = z.object({
  schoolName: z.string().min(1, 'School name is required'),
  address: z.string().min(1, 'Address is required'),
  city: z.string().min(1, 'City is required'),
  state: z.string().min(1, 'State is required'),
  postalCode: z.string().min(1, 'Postal code is required'),
  phoneNumber: z.string().min(1, 'Phone number is required'),
  email: z.string().email('Invalid email'),
  website: z.string().optional(),
})

const academicYearSchema = z.object({
  year: z.string().min(4, 'Year must be valid'),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
})

const termSchema = z.object({
  term: z.number().min(1).max(3),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  academicYear: z.string().min(1, 'Academic year is required'),
})

type SchoolSettingsForm = z.infer<typeof schoolSettingsSchema>
type AcademicYearForm = z.infer<typeof academicYearSchema>
type TermForm = z.infer<typeof termSchema>

export default function SettingsPage() {
  const [isAcademicYearModalOpen, setIsAcademicYearModalOpen] = useState(false)
  const [isTermModalOpen, setIsTermModalOpen] = useState(false)

  // School Settings Form
  const {
    register: registerSettings,
    handleSubmit: handleSettingsSubmit,
    formState: { errors: settingsErrors },
  } = useForm<SchoolSettingsForm>({
    resolver: zodResolver(schoolSettingsSchema),
    defaultValues: {
      schoolName: 'EduCore School',
      address: '123 Main Street',
      city: 'Nairobi',
      state: 'Nairobi',
      postalCode: '00100',
      phoneNumber: '+254 700 000 000',
      email: 'info@educore.edu.ke',
      website: 'www.educore.edu.ke',
    },
  })

  // Academic Year Form
  const {
    register: registerAcademicYear,
    handleSubmit: handleAcademicYearSubmit,
    formState: { errors: academicYearErrors },
    reset: resetAcademicYear,
  } = useForm<AcademicYearForm>({
    resolver: zodResolver(academicYearSchema),
  })

  // Term Form
  const {
    register: registerTerm,
    handleSubmit: handleTermSubmit,
    formState: { errors: termErrors },
    reset: resetTerm,
  } = useForm<TermForm>({
    resolver: zodResolver(termSchema),
  })

  const saveSettingsMutation = useMutation({
    mutationFn: (data: SchoolSettingsForm) => {
      // Simulate API call
      return Promise.resolve(data)
    },
    onSuccess: () => {
      alert('School settings saved successfully')
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const createAcademicYearMutation = useMutation({
    mutationFn: (data: AcademicYearForm) => Promise.resolve(data),
    onSuccess: () => {
      alert('Academic year created successfully')
      resetAcademicYear()
      setIsAcademicYearModalOpen(false)
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const createTermMutation = useMutation({
    mutationFn: (data: TermForm) => Promise.resolve(data),
    onSuccess: () => {
      alert('Term created successfully')
      resetTerm()
      setIsTermModalOpen(false)
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const academicYears = [
    { year: '2023/2024', startDate: '2023-01-09', endDate: '2023-11-30' },
    { year: '2024/2025', startDate: '2024-01-08', endDate: '2024-11-29' },
  ]

  const terms = [
    { term: 1, academicYear: '2024/2025', startDate: '2024-01-08', endDate: '2024-04-11' },
    { term: 2, academicYear: '2024/2025', startDate: '2024-04-29', endDate: '2024-08-08' },
    { term: 3, academicYear: '2024/2025', startDate: '2024-08-26', endDate: '2024-11-29' },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-neutral-900">Settings</h1>
        <p className="text-neutral-600">Manage school configuration and academic calendar</p>
      </div>

      {/* School Settings */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">School Settings</h2>
        </CardHeader>
        <CardBody>
          <form
            onSubmit={handleSettingsSubmit((data) => saveSettingsMutation.mutate(data))}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="School Name"
                {...registerSettings('schoolName')}
                error={settingsErrors.schoolName?.message}
              />

              <Input
                label="Email"
                type="email"
                {...registerSettings('email')}
                error={settingsErrors.email?.message}
              />

              <Input
                label="Phone Number"
                {...registerSettings('phoneNumber')}
                error={settingsErrors.phoneNumber?.message}
              />

              <Input
                label="Website"
                {...registerSettings('website')}
                error={settingsErrors.website?.message}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Address"
                {...registerSettings('address')}
                error={settingsErrors.address?.message}
              />

              <Input
                label="City"
                {...registerSettings('city')}
                error={settingsErrors.city?.message}
              />

              <Input
                label="State/Province"
                {...registerSettings('state')}
                error={settingsErrors.state?.message}
              />

              <Input
                label="Postal Code"
                {...registerSettings('postalCode')}
                error={settingsErrors.postalCode?.message}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={saveSettingsMutation.isPending}>
                Save Settings
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Academic Years */}
      <Card>
        <CardHeader className="flex justify-between items-center">
          <h2 className="text-lg font-semibold">Academic Years</h2>
          <Button size="sm" onClick={() => setIsAcademicYearModalOpen(true)}>
            Add Academic Year
          </Button>
        </CardHeader>
        <CardBody>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50">
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    Year
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    Start Date
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    End Date
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {academicYears.map((ay) => (
                  <tr key={ay.year} className="border-b border-neutral-200">
                    <td className="px-6 py-4 text-sm text-neutral-700 font-semibold">
                      {ay.year}
                    </td>
                    <td className="px-6 py-4 text-sm text-neutral-700">
                      {new Date(ay.startDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-neutral-700">
                      {new Date(ay.endDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <Button variant="secondary" size="sm">
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {/* Terms */}
      <Card>
        <CardHeader className="flex justify-between items-center">
          <h2 className="text-lg font-semibold">Academic Terms</h2>
          <Button size="sm" onClick={() => setIsTermModalOpen(true)}>
            Add Term
          </Button>
        </CardHeader>
        <CardBody>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50">
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    Term
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    Academic Year
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    Start Date
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    End Date
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-neutral-700">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {terms.map((term) => (
                  <tr key={`${term.academicYear}-${term.term}`} className="border-b border-neutral-200">
                    <td className="px-6 py-4 text-sm text-neutral-700 font-semibold">
                      Term {term.term}
                    </td>
                    <td className="px-6 py-4 text-sm text-neutral-700">
                      {term.academicYear}
                    </td>
                    <td className="px-6 py-4 text-sm text-neutral-700">
                      {new Date(term.startDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-neutral-700">
                      {new Date(term.endDate).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <Button variant="secondary" size="sm">
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {/* Academic Year Modal */}
      <Modal
        isOpen={isAcademicYearModalOpen}
        onClose={() => {
          setIsAcademicYearModalOpen(false)
          resetAcademicYear()
        }}
        title="Add Academic Year"
        size="md"
      >
        <form
          onSubmit={handleAcademicYearSubmit((data) => createAcademicYearMutation.mutate(data))}
          className="space-y-4"
        >
          <Input
            label="Academic Year"
            placeholder="e.g., 2024/2025"
            {...registerAcademicYear('year')}
            error={academicYearErrors.year?.message}
          />

          <Input
            label="Start Date"
            type="date"
            {...registerAcademicYear('startDate')}
            error={academicYearErrors.startDate?.message}
          />

          <Input
            label="End Date"
            type="date"
            {...registerAcademicYear('endDate')}
            error={academicYearErrors.endDate?.message}
          />

          <div className="flex justify-end gap-3 mt-6">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsAcademicYearModalOpen(false)
                resetAcademicYear()
              }}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={createAcademicYearMutation.isPending}>
              Create
            </Button>
          </div>
        </form>
      </Modal>

      {/* Term Modal */}
      <Modal
        isOpen={isTermModalOpen}
        onClose={() => {
          setIsTermModalOpen(false)
          resetTerm()
        }}
        title="Add Academic Term"
        size="md"
      >
        <form
          onSubmit={handleTermSubmit((data) => createTermMutation.mutate(data))}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Term</label>
            <select
              {...registerTerm('term')}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="1">Term 1</option>
              <option value="2">Term 2</option>
              <option value="3">Term 3</option>
            </select>
            {termErrors.term && <p className="text-sm text-danger-600 mt-1">{termErrors.term.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Academic Year
            </label>
            <select
              {...registerTerm('academicYear')}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              {academicYears.map((ay) => (
                <option key={ay.year} value={ay.year}>
                  {ay.year}
                </option>
              ))}
            </select>
            {termErrors.academicYear && (
              <p className="text-sm text-danger-600 mt-1">{termErrors.academicYear.message}</p>
            )}
          </div>

          <Input
            label="Start Date"
            type="date"
            {...registerTerm('startDate')}
            error={termErrors.startDate?.message}
          />

          <Input
            label="End Date"
            type="date"
            {...registerTerm('endDate')}
            error={termErrors.endDate?.message}
          />

          <div className="flex justify-end gap-3 mt-6">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsTermModalOpen(false)
                resetTerm()
              }}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={createTermMutation.isPending}>
              Create Term
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
