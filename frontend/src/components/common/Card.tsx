import React from 'react'
import { cn } from '@/lib/utils'

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode
}

interface CardHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode
}

interface CardBodyProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode
}

interface CardFooterProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode
}

const Card = ({ children, className, ...props }: CardProps) => (
  <div
    className={cn('bg-white rounded-lg shadow-base border border-neutral-200', className)}
    {...props}
  >
    {children}
  </div>
)

const CardHeader = ({ children, className, ...props }: CardHeaderProps) => (
  <div className={cn('px-6 py-4 border-b border-neutral-200', className)} {...props}>
    {children}
  </div>
)

const CardBody = ({ children, className, ...props }: CardBodyProps) => (
  <div className={cn('px-6 py-4', className)} {...props}>
    {children}
  </div>
)

const CardFooter = ({ children, className, ...props }: CardFooterProps) => (
  <div
    className={cn('px-6 py-4 border-t border-neutral-200 bg-neutral-50', className)}
    {...props}
  >
    {children}
  </div>
)

export default Card
export { Card, CardHeader, CardBody, CardFooter }
