import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import ErrorBoundary from '@/components/common/ErrorBoundary'
import { setupAutoSync } from '@/lib/offlineStorage'
import { registerServiceWorker } from '@/lib/pwa'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element not found')
}

setupAutoSync()
registerServiceWorker()

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
