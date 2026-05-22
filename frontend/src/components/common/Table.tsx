import React from 'react'
import { cn } from '@/lib/utils'

interface Column<T> {
  key: keyof T | string
  label: string
  render?: (value: any, row: T) => React.ReactNode
  width?: string
  sortable?: boolean
}

interface TableProps<T> {
  columns: Column<T>[]
  data: T[]
  keyExtractor: (row: T, index: number) => string | number
  isLoading?: boolean
  isEmpty?: boolean
  emptyMessage?: string
  onRowClick?: (row: T) => void
  className?: string
  rowClassName?: string
}

function Table<T>({
  columns,
  data,
  keyExtractor,
  isLoading,
  isEmpty,
  emptyMessage = 'No data available',
  onRowClick,
  className,
  rowClassName,
}: TableProps<T>) {
  if (isLoading) {
    return (
      <div className={cn('bg-white rounded-lg shadow-base overflow-hidden', className)}>
        <div className="p-8 text-center">
          <div className="inline-flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
          </div>
        </div>
      </div>
    )
  }

  if (isEmpty || data.length === 0) {
    return (
      <div className={cn('bg-white rounded-lg shadow-base overflow-hidden', className)}>
        <div className="p-8 text-center text-neutral-500">
          {emptyMessage}
        </div>
      </div>
    )
  }

  return (
    <div className={cn('bg-white rounded-lg shadow-base overflow-hidden', className)}>
      <div className="overflow-x-auto">
        <table className="w-full">
          {/* Header */}
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50">
              {columns.map((column) => (
                <th
                  key={String(column.key)}
                  className={cn(
                    'px-6 py-3 text-left text-sm font-semibold text-neutral-700',
                    column.width
                  )}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>

          {/* Body */}
          <tbody>
            {data.map((row, index) => (
              <tr
                key={keyExtractor(row, index)}
                onClick={() => onRowClick?.(row)}
                className={cn(
                  'border-b border-neutral-200 transition-colors',
                  onRowClick && 'cursor-pointer hover:bg-neutral-50',
                  rowClassName
                )}
              >
                {columns.map((column) => {
                  const value = (row as Record<string, any>)[column.key as string]
                  return (
                    <td
                      key={String(column.key)}
                      className={cn(
                        'px-6 py-4 text-sm text-neutral-700',
                        column.width
                      )}
                    >
                      {column.render ? column.render(value, row) : String(value)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default Table
