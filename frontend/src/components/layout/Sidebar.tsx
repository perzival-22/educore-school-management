import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  BookOpen,
  ClipboardList,
  BarChart3,
  DollarSign,
  ClipboardCheck,
  Calendar,
  Megaphone,
  FileText,
  AlertTriangle,
  Settings,
  ChevronLeft,
  LogOut,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'
import { useUIStore } from '@/stores/uiStore'
import { Role } from '@/types'

interface NavItem {
  label: string
  icon: React.ReactNode
  path: string
  roles: Role[]
}

const navItems: NavItem[] = [
  {
    label: 'Dashboard',
    icon: <LayoutDashboard size={20} />,
    path: '/dashboard',
    roles: Object.values(Role),
  },
  {
    label: 'Students',
    icon: <Users size={20} />,
    path: '/students',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR],
  },
  {
    label: 'Teachers',
    icon: <BookOpen size={20} />,
    path: '/teachers',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN],
  },
  {
    label: 'Classes',
    icon: <ClipboardList size={20} />,
    path: '/classes',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR, Role.HEAD_OF_DEPARTMENT],
  },
  {
    label: 'Attendance',
    icon: <ClipboardCheck size={20} />,
    path: '/attendance',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.TEACHER, Role.HEAD_OF_DEPARTMENT],
  },
  {
    label: 'Grades',
    icon: <BarChart3 size={20} />,
    path: '/grades',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.TEACHER, Role.HEAD_OF_DEPARTMENT, Role.PARENT],
  },
  {
    label: 'Finance',
    icon: <DollarSign size={20} />,
    path: '/finance',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.BURSAR],
  },
  {
    label: 'Admissions',
    icon: <FileText size={20} />,
    path: '/admissions',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.REGISTRAR],
  },
  {
    label: 'Events',
    icon: <Calendar size={20} />,
    path: '/events',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN],
  },
  {
    label: 'Announcements',
    icon: <Megaphone size={20} />,
    path: '/announcements',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN],
  },
  {
    label: 'Risk Dashboard',
    icon: <AlertTriangle size={20} />,
    path: '/risk-dashboard',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN],
  },
  {
    label: 'Reports',
    icon: <FileText size={20} />,
    path: '/reports',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.BURSAR, Role.HEAD_OF_DEPARTMENT],
  },
  {
    label: 'Users',
    icon: <Users size={20} />,
    path: '/users',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN],
  },
  {
    label: 'Settings',
    icon: <Settings size={20} />,
    path: '/settings',
    roles: [Role.SUPER_ADMIN, Role.SCHOOL_ADMIN],
  },
]

function Sidebar() {
  const { user, logout } = useAuth()
  const { sidebarOpen, setSidebarOpen } = useUIStore()
  const location = useLocation()

  if (!user) return null

  const visibleItems = navItems.filter((item) => item.roles.includes(user.role))

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 h-screen bg-neutral-900 text-white transition-all duration-300 z-30',
        sidebarOpen ? 'w-64' : 'w-20'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-neutral-800">
        {sidebarOpen && (
          <div className="flex-1">
            <h1 className="text-lg font-bold">EduCore</h1>
          </div>
        )}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-1.5 hover:bg-neutral-800 rounded-md transition-colors"
        >
          <ChevronLeft size={20} className={sidebarOpen ? '' : 'rotate-180'} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-2">
        <ul className="space-y-2">
          {visibleItems.map((item) => {
            const isActive = location.pathname === item.path
            return (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors',
                    'hover:bg-neutral-800',
                    isActive && 'bg-primary-600 text-white'
                  )}
                  title={!sidebarOpen ? item.label : undefined}
                >
                  <span className="flex-shrink-0">{item.icon}</span>
                  {sidebarOpen && <span className="text-sm font-medium">{item.label}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Footer */}
      <div className="border-t border-neutral-800 p-2">
        <button
          onClick={logout}
          className={cn(
            'w-full flex items-center gap-3 px-3 py-2.5 rounded-md',
            'text-danger-400 hover:bg-neutral-800 transition-colors',
            'justify-center',
            sidebarOpen && 'justify-start'
          )}
          title={!sidebarOpen ? 'Logout' : undefined}
        >
          <LogOut size={20} />
          {sidebarOpen && <span className="text-sm font-medium">Logout</span>}
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
