import React from 'react'
import { cn } from '@/lib/utils'
import Sidebar from './Sidebar'
import Header from './Header'
import { useUIStore } from '@/stores/uiStore'

interface DashboardLayoutProps {
  children: React.ReactNode
  className?: string
}

function DashboardLayout({ children, className }: DashboardLayoutProps) {
  const { sidebarOpen } = useUIStore()

  return (
    <div className="min-h-screen bg-neutral-50">
      <Sidebar />
      <Header />

      {/* Main content */}
      <main
        className={cn(
          'fixed top-16 bottom-0 overflow-y-auto',
          'transition-all duration-300',
          sidebarOpen ? 'left-64' : 'left-20',
          'right-0'
        )}
      >
        <div className={cn('page-container', className)}>
          {children}
        </div>
      </main>
    </div>
  )
}

export default DashboardLayout
