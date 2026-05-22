import React, { useState, useEffect } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Wifi, WifiOff, CheckCircle, XCircle } from 'lucide-react'
import { attendanceApi, classesApi, StudentListItem } from '@/services/api'
import { AttendanceStatus } from '@/types'
import Button from '@/components/common/Button'
import Card, { CardHeader, CardBody } from '@/components/common/Card'
import Badge from '@/components/common/Badge'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { saveAttendanceOffline, syncPendingAttendance } from '@/lib/offlineStorage'

interface StudentAttendance {
  studentId: string
  status: AttendanceStatus
  remarks?: string
}

interface AttendanceFormState {
  classId: string
  date: string
  entries: StudentAttendance[]
  isOffline: boolean
  syncStatus: 'synced' | 'pending' | 'failed'
}

const MarkAttendancePage = () => {
  const { classId } = useParams<{ classId: string }>()
  const navigate = useNavigate()
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split('T')[0]
  )
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle')
  const [attendanceData, setAttendanceData] = useState<Map<string, StudentAttendance>>(new Map())

  // Handle online/offline changes
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      // Attempt sync when coming back online
      attemptSync()
    }
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Fetch class details
  const {
    data: classResponse,
    isLoading: classLoading,
    error: classError,
  } = useQuery({
    queryKey: ['class', classId],
    queryFn: () => classesApi.getClass(classId!),
    enabled: !!classId,
  })

  // Fetch class students
  const {
    data: studentsResponse,
    isLoading: studentsLoading,
  } = useQuery({
    queryKey: ['class-students', classId],
    queryFn: () => classesApi.getClassStudents(classId!, { limit: 500 }),
    enabled: !!classId,
  })

  // Submit attendance mutation
  const submitMutation = useMutation({
    mutationFn: async (entries: StudentAttendance[]) => {
      const submitData = {
        classId: classId!,
        date: selectedDate,
        entries: entries.map((e) => ({
          studentId: e.studentId,
          status: e.status,
          remarks: e.remarks,
        })),
      }

      if (!isOnline) {
        // Save offline
        await saveAttendanceOffline(submitData)
        return submitData
      }

      return attendanceApi.submitAttendance(submitData)
    },
    onSuccess: async () => {
      setSyncStatus('success')
      setTimeout(() => {
        navigate('/attendance')
      }, 2000)
    },
    onError: () => {
      setSyncStatus('error')
    },
  })

  const attemptSync = async () => {
    if (!isOnline) return

    setSyncStatus('syncing')
    try {
      await syncPendingAttendance()
      setSyncStatus('success')
    } catch (error) {
      setSyncStatus('error')
    }
  }

  const klass = classResponse
  const students = studentsResponse?.items || []

  if (classLoading) {
    return <LoadingSpinner fullScreen />
  }

  if (classError || !klass) {
    return (
      <div className="text-center py-8">
        <p className="text-neutral-600">Class not found</p>
        <Button onClick={() => navigate('/attendance')} className="mt-4">
          Back to Attendance
        </Button>
      </div>
    )
  }

  const handleAttendanceChange = (
    studentId: string,
    status: AttendanceStatus,
    remarks?: string
  ) => {
    const newData = new Map(attendanceData)
    newData.set(studentId, { studentId, status, remarks })
    setAttendanceData(newData)
  }

  const handleSubmit = () => {
    const entries = Array.from(attendanceData.values())
    if (entries.length === 0) {
      alert('Please mark attendance for at least one student')
      return
    }
    submitMutation.mutate(entries)
  }

  const handleMarkAll = (status: AttendanceStatus) => {
    const newData = new Map<string, StudentAttendance>()
    students.forEach((student: StudentListItem) => {
      newData.set(student.id, { studentId: student.id, status })
    })
    setAttendanceData(newData)
  }

  const statusOptions = [
    { value: AttendanceStatus.PRESENT, label: 'Present', color: 'success' },
    { value: AttendanceStatus.ABSENT, label: 'Absent', color: 'danger' },
    { value: AttendanceStatus.LATE, label: 'Late', color: 'warning' },
    { value: AttendanceStatus.EXCUSED, label: 'Excused', color: 'info' },
  ]

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-neutral-600">
        <button
          onClick={() => navigate('/attendance')}
          className="hover:text-primary-600 flex items-center gap-1"
        >
          <ArrowLeft size={16} />
          Attendance
        </button>
        <span>/</span>
        <span className="text-neutral-900 font-medium">Mark Attendance</span>
      </div>

      {/* Header */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">
              Mark Attendance - {klass.name}
            </h1>
            <p className="text-neutral-600 text-sm mt-1">
              {new Date(selectedDate).toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isOnline ? (
              <Badge variant="success" className="flex items-center gap-2">
                <Wifi size={14} />
                Online
              </Badge>
            ) : (
              <Badge variant="warning" className="flex items-center gap-2">
                <WifiOff size={14} />
                Offline
              </Badge>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Date Picker */}
      <Card>
        <CardBody className="flex gap-4 items-end">
          <div className="w-48">
            <label className="block text-sm font-medium text-neutral-700 mb-1.5">
              Date
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
        </CardBody>
      </Card>

      {/* Quick Actions */}
      <Card>
        <CardBody className="flex gap-2 flex-wrap">
          <span className="text-sm text-neutral-600">Mark all as:</span>
          {statusOptions.map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant="secondary"
              onClick={() => handleMarkAll(option.value as AttendanceStatus)}
            >
              {option.label}
            </Button>
          ))}
        </CardBody>
      </Card>

      {/* Sync Status Messages */}
      {!isOnline && (
        <div className="p-4 bg-warning-50 border border-warning-200 rounded-lg flex items-center gap-2 text-warning-800">
          <WifiOff size={20} />
          Offline mode - Attendance will be saved locally and synced when online
        </div>
      )}

      {syncStatus === 'success' && (
        <div className="p-4 bg-success-50 border border-success-200 rounded-lg flex items-center gap-2 text-success-800">
          <CheckCircle size={20} />
          Attendance saved successfully!
        </div>
      )}

      {syncStatus === 'error' && (
        <div className="p-4 bg-danger-50 border border-danger-200 rounded-lg flex items-center gap-2 text-danger-800">
          <XCircle size={20} />
          {isOnline
            ? 'Failed to save attendance. Please try again.'
            : 'Offline - changes saved locally'}
        </div>
      )}

      {/* Students List */}
      <div className="space-y-2">
        <h2 className="text-lg font-semibold text-neutral-900">Students</h2>
        <div className="space-y-2 max-h-[600px] overflow-y-auto">
          {studentsLoading ? (
            <LoadingSpinner />
          ) : students.length === 0 ? (
            <Card>
              <CardBody className="text-center text-neutral-600 py-8">
                No students in this class
              </CardBody>
            </Card>
          ) : (
            students.map((student: StudentListItem) => {
              const currentStatus = attendanceData.get(student.id)?.status || AttendanceStatus.PRESENT
              return (
                <Card key={student.id} className="bg-neutral-50">
                  <CardBody className="py-3 px-4 flex items-center justify-between">
                    <div className="flex-1">
                      <p className="font-medium text-neutral-900">
                        {student.firstName} {student.lastName}
                      </p>
                      <p className="text-sm text-neutral-600">{student.admissionNumber}</p>
                    </div>
                    <div className="flex gap-2">
                      {statusOptions.map((option) => (
                        <button
                          key={option.value}
                          onClick={() =>
                            handleAttendanceChange(
                              student.id,
                              option.value as AttendanceStatus
                            )
                          }
                          className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                            currentStatus === option.value
                              ? `bg-${option.color}-600 text-white`
                              : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </CardBody>
                </Card>
              )
            })
          )}
        </div>
      </div>

      {/* Submit Button */}
      {students.length > 0 && (
        <div className="flex justify-end gap-3">
          <Button
            variant="secondary"
            onClick={() => navigate('/attendance')}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            isLoading={submitMutation.isPending}
          >
            Submit Attendance
          </Button>
        </div>
      )}
    </div>
  )
}

export default MarkAttendancePage
