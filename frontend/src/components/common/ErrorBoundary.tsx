import React from 'react'
import Button from '@/components/common/Button'

interface ErrorBoundaryProps {
  children: React.ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('Application render error:', error, errorInfo)
  }

  handleRetry = (): void => {
    this.setState({ hasError: false })
  }

  handleReload = (): void => {
    window.location.reload()
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-neutral-50 px-6">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-base">
            <h1 className="text-2xl font-bold text-neutral-900">Something went wrong</h1>
            <p className="mt-3 text-sm text-neutral-600">
              The app recovered into safe mode so you do not lose the whole session. Try reloading the screen.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={this.handleRetry}>Try Again</Button>
              <Button variant="secondary" onClick={this.handleReload}>
                Reload App
              </Button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
