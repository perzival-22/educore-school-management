import React from 'react'
import { AlertCircle, CheckCircle, AlertTriangle, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface AlertProps {
  type: 'success' | 'error' | 'warning' | 'info'
  title?: string
  message: string
  onClose?: () => void
  className?: string
}

const Alert = ({ type, title, message, onClose, className }: AlertProps) => {
  const styles = {
    success: {
      bg: 'bg-success-50 border-success-200',
      text: 'text-success-800',
      icon: 'text-success-600',
      Icon: CheckCircle,
    },
    error: {
      bg: 'bg-danger-50 border-danger-200',
      text: 'text-danger-800',
      icon: 'text-danger-600',
      Icon: AlertCircle,
    },
    warning: {
      bg: 'bg-warning-50 border-warning-200',
      text: 'text-warning-800',
      icon: 'text-warning-600',
      Icon: AlertTriangle,
    },
    info: {
      bg: 'bg-primary-50 border-primary-200',
      text: 'text-primary-800',
      icon: 'text-primary-600',
      Icon: Info,
    },
  }

  const style = styles[type]
  const Icon = style.Icon

  return (
    <div className={cn('rounded-lg border p-4', style.bg, style.text, className)}>
      <div className="flex gap-3">
        <Icon className={cn('h-5 w-5 mt-0.5 flex-shrink-0', style.icon)} />
        <div className="flex-1">
          {title && <h4 className="font-semibold mb-1">{title}</h4>}
          <p className="text-sm">{message}</p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="text-inherit hover:opacity-75 transition-opacity"
          >
            <X size={18} />
          </button>
        )}
      </div>
    </div>
  )
}

export default Alert
