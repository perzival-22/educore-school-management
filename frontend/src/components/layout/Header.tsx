import React, { useState } from 'react'
import { Bell, WifiOff, LogOut, User } from 'lucide-react'
import { cn, getInitials } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'
import { useUIStore } from '@/stores/uiStore'

function Header() {
  const { user, logout } = useAuth()
  const { sidebarOpen } = useUIStore()
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [showMenu, setShowMenu] = useState(false)

  React.useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  if (!user) return null

  return (
    <header
      className={cn(
        'fixed top-0 right-0 h-16 bg-white border-b border-neutral-200 z-20',
        'transition-all duration-300',
        sidebarOpen ? 'left-64' : 'left-20'
      )}
    >
      <div className="flex items-center justify-between h-full px-6">
        {/* Left side */}
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-neutral-900">Welcome back, {user.firstName}</h2>
        </div>

        {/* Right side */}
        <div className="flex items-center gap-4">
          {/* Offline indicator */}
          {!isOnline && (
            <div className="flex items-center gap-2 text-sm text-warning-600 bg-warning-50 px-3 py-1 rounded-full">
              <WifiOff size={16} />
              <span>Offline</span>
            </div>
          )}

          {/* Notifications */}
          <button className="relative p-2 text-neutral-600 hover:bg-neutral-100 rounded-lg transition-colors">
            <Bell size={20} />
            <span className="absolute top-1 right-1 h-2 w-2 bg-danger-600 rounded-full" />
          </button>

          {/* User menu */}
          <div className="relative">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="flex items-center gap-2 p-1.5 hover:bg-neutral-100 rounded-lg transition-colors"
            >
              <div className="h-8 w-8 rounded-full bg-primary-600 text-white flex items-center justify-center text-sm font-semibold">
                {getInitials(user.firstName, user.lastName)}
              </div>
              <div className="hidden sm:block text-sm">
                <p className="font-medium text-neutral-900">{user.firstName}</p>
                <p className="text-xs text-neutral-500">{user.role.replace(/_/g, ' ')}</p>
              </div>
            </button>

            {/* Dropdown menu */}
            {showMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-neutral-200 z-50">
                <div className="px-4 py-3 border-b border-neutral-200">
                  <p className="text-sm font-medium text-neutral-900">{user.firstName} {user.lastName}</p>
                  <p className="text-xs text-neutral-500">{user.email}</p>
                </div>
                <div className="py-2">
                  <button
                    onClick={() => {
                      setShowMenu(false)
                      // Navigate to profile
                    }}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-100 transition-colors"
                  >
                    <User size={16} />
                    Profile
                  </button>
                  <button
                    onClick={() => {
                      setShowMenu(false)
                      logout()
                    }}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-danger-600 hover:bg-danger-50 transition-colors"
                  >
                    <LogOut size={16} />
                    Logout
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

export default Header
