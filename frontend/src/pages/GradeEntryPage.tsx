import React, { useEffect } from 'react'
import { useForm, useFieldArray, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Card, CardBody, CardHeader } from '@/components/common/Card'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import { useAuth } from '@/hooks/useAuth'
import { classesApi, gradesApi, studentsApi } from '@/lib/api'

const gradeEntrySchema = z.object({
  grades: z.array(
    z.object({
      studentId: z.string(),
      assignmentScore: z.number().min(0).max(100).optional(),
      catScore: z.number().min(0).max(100).optional(),
      midtermScore: z.number().min(0).max(100).optional(),
      finalScore: z.number().min(0).max(100).optional(),
      comment: z.string().optional(),
    })
  ),
})

type GradeEntryForm = z.infer<typeof gradeEntrySchema>

export default function GradeEntryPage() {
  const [searchParams] = useSearchParams()
  const classId = searchParams.get('class') || ''
  const subjectId = searchParams.get('subject') || ''
  const term = parseInt(searchParams.get('term') || '1')

  const { user } = useAuth()

  const { data: classData } = useQuery({
    queryKey: ['class', classId],
    queryFn: () => classesApi.get(classId),
    enabled: !!classId,
  })

  const { data: studentsData } = useQuery({
    queryKey: ['students', classId],
    queryFn: () => studentsApi.list(1, 100, { classId }),
    enabled: !!classId,
  })

  const submitGradesMutation = useMutation({
    mutationFn: (data: GradeEntryForm) =>
      gradesApi.create({
        classId,
        subjectId,
        term,
        grades: data.grades,
      }),
    onSuccess: () => {
      alert('Grades submitted successfully')
      window.history.back()
    },
    onError: (error: any) => {
      alert(`Error: ${error.message}`)
    },
  })

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<GradeEntryForm>({
    resolver: zodResolver(gradeEntrySchema),
    defaultValues: {
      grades: [],
    },
  })

  const { fields } = useFieldArray({
    control,
    name: 'grades',
  })

  // Initialize form with students
  useEffect(() => {
    if (studentsData?.data?.data) {
      const students = studentsData.data.data
      // Initialize fields with student data
    }
  }, [studentsData])

  const students = studentsData?.data?.data || []
  const className = classData?.data?.name || 'Unknown Class'

  const calculateTotal = (values: any) => {
    const scores = [
      values.assignmentScore || 0,
      values.catScore || 0,
      values.midtermScore || 0,
      values.finalScore || 0,
    ]
    return scores.reduce((a, b) => a + b, 0) / 4
  }

  const getGrade = (total: number): string => {
    if (total >= 90) return 'A'
    if (total >= 80) return 'B'
    if (total >= 70) return 'C'
    if (total >= 60) return 'D'
    return 'F'
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-neutral-900">
          Grade Entry - {className} - Subject {subjectId} - Term {term}
        </h1>
        <p className="text-neutral-600">Enter grades for all students in this class</p>
      </div>

      <form onSubmit={handleSubmit((data) => submitGradesMutation.mutate(data))}>
        <Card>
          <CardBody>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50">
                    <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">
                      Student Name
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-neutral-700">
                      Assignment
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-neutral-700">
                      CAT
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-neutral-700">
                      Midterm
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-neutral-700">
                      Final
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-neutral-700">
                      Total
                    </th>
                    <th className="px-4 py-3 text-center text-sm font-semibold text-neutral-700">
                      Grade
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold text-neutral-700">
                      Comment
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student: any, index: number) => {
                    const fieldIndex = fields.findIndex((f) => f.id === student.id) || index
                    return (
                      <tr key={student.id} className="border-b border-neutral-200">
                        <td className="px-4 py-3 text-sm text-neutral-700">
                          {student.firstName} {student.lastName}
                        </td>
                        <td className="px-4 py-3">
                          <Controller
                            control={control}
                            name={`grades.${fieldIndex}.assignmentScore`}
                            render={({ field }) => (
                              <input
                                {...field}
                                type="number"
                                min="0"
                                max="100"
                                className="w-16 px-2 py-1 border border-neutral-300 rounded text-center text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                              />
                            )}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <Controller
                            control={control}
                            name={`grades.${fieldIndex}.catScore`}
                            render={({ field }) => (
                              <input
                                {...field}
                                type="number"
                                min="0"
                                max="100"
                                className="w-16 px-2 py-1 border border-neutral-300 rounded text-center text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                              />
                            )}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <Controller
                            control={control}
                            name={`grades.${fieldIndex}.midtermScore`}
                            render={({ field }) => (
                              <input
                                {...field}
                                type="number"
                                min="0"
                                max="100"
                                className="w-16 px-2 py-1 border border-neutral-300 rounded text-center text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                              />
                            )}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <Controller
                            control={control}
                            name={`grades.${fieldIndex}.finalScore`}
                            render={({ field }) => (
                              <input
                                {...field}
                                type="number"
                                min="0"
                                max="100"
                                className="w-16 px-2 py-1 border border-neutral-300 rounded text-center text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                              />
                            )}
                          />
                        </td>
                        <td className="px-4 py-3 text-center text-sm font-semibold">
                          -
                        </td>
                        <td className="px-4 py-3 text-center text-sm font-semibold">
                          -
                        </td>
                        <td className="px-4 py-3">
                          <Controller
                            control={control}
                            name={`grades.${fieldIndex}.comment`}
                            render={({ field }) => (
                              <input
                                {...field}
                                type="text"
                                placeholder="Comment"
                                className="w-40 px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                              />
                            )}
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {students.length === 0 && (
              <div className="text-center py-8 text-neutral-500">
                No students found in this class
              </div>
            )}
          </CardBody>
        </Card>

        {/* Submit Button */}
        <div className="flex justify-end gap-4 mt-6">
          <Button variant="secondary" onClick={() => window.history.back()}>
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={submitGradesMutation.isPending}
            disabled={students.length === 0}
          >
            Submit Grades
          </Button>
        </div>
      </form>
    </div>
  )
}
