import React from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import { AuthProvider } from '@/contexts/AuthContext'
import ProtectedRoute from '@/components/auth/ProtectedRoute'
import DashboardLayout from '@/components/layout/DashboardLayout'
import LoginPage from '@/components/auth/LoginPage'
import DashboardPage from '@/pages/DashboardPage'
import StudentsPage from '@/pages/StudentsPage'
import StudentDetailPage from '@/pages/StudentDetailPage'
import TeachersPage from '@/pages/TeachersPage'
import TeacherDetailPage from '@/pages/TeacherDetailPage'
import ClassesPage from '@/pages/ClassesPage'
import ClassDetailPage from '@/pages/ClassDetailPage'
import AttendancePage from '@/pages/AttendancePage'
import MarkAttendancePage from '@/pages/MarkAttendancePage'
import GradesPage from '@/pages/GradesPage'
import GradeEntryPage from '@/pages/GradeEntryPage'
import FinancePage from '@/pages/FinancePage'
import StudentFeePage from '@/pages/StudentFeePage'
import AdmissionsPage from '@/pages/AdmissionsPage'
import EventsPage from '@/pages/EventsPage'
import AnnouncementsPage from '@/pages/AnnouncementsPage'
import RiskDashboardPage from '@/pages/RiskDashboardPage'
import ReportsPage from '@/pages/ReportsPage'
import ParentPortalPage from '@/pages/ParentPortalPage'
import SettingsPage from '@/pages/SettingsPage'
import UserManagementPage from '@/pages/UserManagementPage'
import { Role } from '@/types'

// Create query client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<LoginPage />} />

            {/* Protected routes with layout */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <DashboardLayout>
                    <DashboardPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardLayout>
                    <DashboardPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Students */}
            <Route
              path="/students"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR]}>
                  <DashboardLayout>
                    <StudentsPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/students/:id"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR]}>
                  <DashboardLayout>
                    <StudentDetailPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Teachers */}
            <Route
              path="/teachers"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN]}>
                  <DashboardLayout>
                    <TeachersPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/teachers/:id"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN]}>
                  <DashboardLayout>
                    <TeacherDetailPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Classes */}
            <Route
              path="/classes"
              element={
                <ProtectedRoute
                  requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR, Role.HEAD_OF_DEPARTMENT]}
                >
                  <DashboardLayout>
                    <ClassesPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/classes/:id"
              element={
                <ProtectedRoute
                  requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR, Role.HEAD_OF_DEPARTMENT]}
                >
                  <DashboardLayout>
                    <ClassDetailPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Attendance */}
            <Route
              path="/attendance"
              element={
                <ProtectedRoute
                  requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.TEACHER, Role.HEAD_OF_DEPARTMENT]}
                >
                  <DashboardLayout>
                    <AttendancePage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/attendance/mark/:classId"
              element={
                <ProtectedRoute
                  requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.TEACHER, Role.HEAD_OF_DEPARTMENT]}
                >
                  <DashboardLayout>
                    <MarkAttendancePage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Grades */}
            <Route
              path="/grades"
              element={
                <ProtectedRoute
                  requiredRoles={[
                    Role.SUPER_ADMIN,
                    Role.SCHOOL_ADMIN,
                    Role.TEACHER,
                    Role.HEAD_OF_DEPARTMENT,
                    Role.PARENT,
                  ]}
                >
                  <DashboardLayout>
                    <GradesPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/grades/entry/:classId/:subjectId"
              element={
                <ProtectedRoute
                  requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.TEACHER, Role.HEAD_OF_DEPARTMENT]}
                >
                  <DashboardLayout>
                    <GradeEntryPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Finance */}
            <Route
              path="/finance"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.BURSAR]}>
                  <DashboardLayout>
                    <FinancePage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/finance/student/:studentId"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.BURSAR]}>
                  <DashboardLayout>
                    <StudentFeePage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Admissions */}
            <Route
              path="/admissions"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR]}>
                  <DashboardLayout>
                    <AdmissionsPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Events */}
            <Route
              path="/events"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN]}>
                  <DashboardLayout>
                    <EventsPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Announcements */}
            <Route
              path="/announcements"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN]}>
                  <DashboardLayout>
                    <AnnouncementsPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Risk Dashboard */}
            <Route
              path="/risk-dashboard"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN]}>
                  <DashboardLayout>
                    <RiskDashboardPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Reports */}
            <Route
              path="/reports"
              element={
                <ProtectedRoute
                  requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.BURSAR, Role.HEAD_OF_DEPARTMENT]}
                >
                  <DashboardLayout>
                    <ReportsPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Parent Portal */}
            <Route
              path="/parent"
              element={
                <ProtectedRoute requiredRoles={[Role.PARENT]}>
                  <DashboardLayout>
                    <ParentPortalPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Settings */}
            <Route
              path="/settings"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN]}>
                  <DashboardLayout>
                    <SettingsPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Users */}
            <Route
              path="/users"
              element={
                <ProtectedRoute requiredRoles={[Role.SUPER_ADMIN, Role.SCHOOL_ADMIN]}>
                  <DashboardLayout>
                    <UserManagementPage />
                  </DashboardLayout>
                </ProtectedRoute>
              }
            />

            {/* Catch all - redirect to home */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App
