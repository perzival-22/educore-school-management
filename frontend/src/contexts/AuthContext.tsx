import React, { createContext, useCallback, useEffect, useState } from 'react'
import { User, AuthResponse, RefreshAuthResponse } from '@/types'
import { authApi } from '@/lib/api'

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => void
  refreshAuth: () => Promise<void>
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined)

interface AuthProviderProps {
  children: React.ReactNode
}

const STORAGE_KEYS = {
  AUTH_TOKEN: 'authToken',
  REFRESH_TOKEN: 'refreshToken',
  USER: 'user',
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Initialize auth state from storage
  useEffect(() => {
    const initializeAuth = async () => {
      const storedUser = localStorage.getItem(STORAGE_KEYS.USER)
      const authToken = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)

      if (storedUser && authToken) {
        try {
          setUser(JSON.parse(storedUser))
          // Optionally verify token with backend
        } catch (error) {
          console.error('Failed to initialize auth:', error)
          localStorage.removeItem(STORAGE_KEYS.USER)
          localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN)
        }
      }
      setIsLoading(false)
    }

    initializeAuth()
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    try {
      setIsLoading(true)
      const response = await authApi.login(email, password)
      const { user: userData, tokens } = response.data.data as AuthResponse

      // Store tokens and user
      localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, tokens.accessToken)
      localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken)
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(userData))

      setUser(userData)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN)
    localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN)
    localStorage.removeItem(STORAGE_KEYS.USER)
    setUser(null)
  }, [])

  const refreshAuth = useCallback(async () => {
    try {
      const refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN)
      if (!refreshToken) {
        logout()
        return
      }

      const response = await authApi.refresh(refreshToken)
      const { accessToken } = response.data.data as RefreshAuthResponse

      localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, accessToken)
    } catch (error) {
      console.error('Failed to refresh auth:', error)
      logout()
    }
  }, [logout])

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
    refreshAuth,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
