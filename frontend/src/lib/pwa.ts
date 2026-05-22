let serviceWorkerRegistered = false

export function registerServiceWorker(): void {
  if (
    serviceWorkerRegistered ||
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !import.meta.env.PROD
  ) {
    return
  }

  serviceWorkerRegistered = true

  window.addEventListener(
    'load',
    () => {
      void navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch((error) => console.error('Service worker registration failed:', error))
    },
    { once: true }
  )
}
