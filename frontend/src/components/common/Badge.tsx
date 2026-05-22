import React from 'react'
import { cn, getStatusColor } from '@/lib/utils'

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral'
  size?: 'sm' | 'md'
}

const Badge = ({ children, variant = 'neutral', size = 'md', className }: BadgeProps) => {
  const variantStyles = {
    success: 'bg-success-100 text-success-800',
    warning: 'bg-warning-100 text-warning-800',
    danger: 'bg-danger-100 text-danger-800',
    info: 'bg-primary-100 text-primary-800',
    neutral: 'bg-neutral-100 text-neutral-800',
  }

  const sizeStyles = {
    sm: 'px-2 py-1 text-xs font-medium',
    md: 'px-3 py-1 text-sm font-medium',
  }

  return (
    <span
      className={cn(
        'inline-block rounded-full',
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
    >
      {children}
    </span>
  )
}

interface StatusBadgeProps {
  status: string
  size?: 'sm' | 'md'
  className?: string
}

const StatusBadge = ({ status, size = 'md', className }: StatusBadgeProps) => {
  const colorClass = getStatusColor(status)
  const sizeClasses = {
    sm: 'px-2 py-1 text-xs',
    md: 'px-3 py-1 text-sm',
  }

  return (
    <span className={cn('inline-block rounded-full font-medium', colorClass, sizeClasses[size], className)}>
      {status.replace(/_/g, ' ')}
    </span>
  )
}

export default Badge
export { Badge, StatusBadge }
