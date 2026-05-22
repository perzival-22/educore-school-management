import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Input from '@/components/common/Input'
import Button from '@/components/common/Button'
import Alert from '@/components/common/Alert'
import { useAuth } from '@/hooks/useAuth'

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  rememberMe: z.boolean().optional(),
})

type LoginFormData = z.infer<typeof loginSchema>

function LoginPage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: false,
    },
  })

  const onSubmit = async (data: LoginFormData) => {
    try {
      setIsLoading(true)
      setError('')
      await login(data.email, data.password)
      navigate('/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-600 to-primary-800 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-primary-600 to-primary-700 px-6 py-8 text-center">
            <div className="inline-block bg-white rounded-lg p-3 mb-4">
              <svg
                className="h-8 w-8 text-primary-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 6V4m0 2a9 9 0 110 18 9 9 0 010-18zm0 0V4m0 2a9 9 0 110 18 9 9 0 010-18z"
                />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-white mb-2">EduCore</h1>
            <p className="text-primary-100">School Management System</p>
          </div>

          {/* Body */}
          <form onSubmit={handleSubmit(onSubmit)} className="px-6 py-8 space-y-4">
            {error && (
              <Alert
                type="error"
                title="Login Failed"
                message={error}
                onClose={() => setError('')}
              />
            )}

            <Input
              label="Email"
              type="email"
              placeholder="your.email@school.com"
              {...register('email')}
              error={errors.email?.message}
              required
            />

            <Input
              label="Password"
              type="password"
              placeholder="••••••••"
              {...register('password')}
              error={errors.password?.message}
              required
            />

            <div className="flex items-center">
              <input
                type="checkbox"
                id="rememberMe"
                {...register('rememberMe')}
                className="h-4 w-4 text-primary-600 border-neutral-300 rounded"
              />
              <label htmlFor="rememberMe" className="ml-2 text-sm text-neutral-700">
                Remember me
              </label>
            </div>

            <Button
              type="submit"
              isLoading={isLoading}
              className="w-full"
            >
              Sign In
            </Button>
          </form>

          {/* Footer */}
          <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 text-center">
            <p className="text-sm text-neutral-600">
              Contact your administrator if you don't have login credentials
            </p>
          </div>
        </div>

        {/* Support text */}
        <div className="mt-6 text-center text-white text-sm">
          <p>© 2024 EduCore School Management System. All rights reserved.</p>
        </div>
      </div>
    </div>
  )
}

export default LoginPage
