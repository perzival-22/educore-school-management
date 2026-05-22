import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, parseISO } from 'date-fns'

/**
 * Merge Tailwind classes with support for overrides
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/**
 * Format date string to readable format
 */
export function formatDate(
  dateString: string | Date,
  formatStr: string = 'dd MMM yyyy'
): string {
  try {
    const date = typeof dateString === 'string' ? parseISO(dateString) : dateString
    return format(date, formatStr)
  } catch {
    return 'Invalid date'
  }
}

/**
 * Format date and time
 */
export function formatDateTime(
  dateString: string | Date,
  formatStr: string = 'dd MMM yyyy HH:mm'
): string {
  try {
    const date = typeof dateString === 'string' ? parseISO(dateString) : dateString
    return format(date, formatStr)
  } catch {
    return 'Invalid date'
  }
}

/**
 * Format currency
 */
export function formatCurrency(amount: number, currency: string = 'NGN'): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

/**
 * Get initials from name
 */
export function getInitials(firstName: string, lastName?: string): string {
  const first = firstName.charAt(0).toUpperCase()
  const last = lastName?.charAt(0).toUpperCase() || ''
  return first + last
}

/**
 * Capitalize first letter
 */
export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
}

/**
 * Convert enum value to display text
 */
export function enumToString(value: string): string {
  return value
    .split('_')
    .map((word) => capitalize(word))
    .join(' ')
}

/**
 * Truncate text with ellipsis
 */
export function truncate(text: string, length: number): string {
  if (text.length <= length) return text
  return text.slice(0, length) + '...'
}

/**
 * Check if email is valid
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Format percentage
 */
export function formatPercentage(value: number, decimals: number = 1): string {
  return `${(value * 100).toFixed(decimals)}%`
}

/**
 * Get color based on percentage or status
 */
export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    ACTIVE: 'bg-success-100 text-success-800',
    INACTIVE: 'bg-neutral-100 text-neutral-800',
    PRESENT: 'bg-success-100 text-success-800',
    ABSENT: 'bg-danger-100 text-danger-800',
    LATE: 'bg-warning-100 text-warning-800',
    EXCUSED: 'bg-primary-100 text-primary-800',
    PENDING: 'bg-warning-100 text-warning-800',
    PAID: 'bg-success-100 text-success-800',
    OVERDUE: 'bg-danger-100 text-danger-800',
    APPROVED: 'bg-success-100 text-success-800',
    REJECTED: 'bg-danger-100 text-danger-800',
  }
  return colors[status] || 'bg-neutral-100 text-neutral-800'
}

/**
 * Calculate percentage
 */
export function calculatePercentage(part: number, total: number): number {
  if (total === 0) return 0
  return (part / total) * 100
}

/**
 * Debounce function
 */
export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout
  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId)
    timeoutId = setTimeout(() => {
      func(...args)
    }, delay)
  }
}

/**
 * Sleep utility
 */
export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
