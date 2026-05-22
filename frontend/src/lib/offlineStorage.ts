import { openDB, DBSchema, IDBPDatabase } from 'idb'
import { apiClient } from '@/lib/api'

interface PendingAttendance {
  id: string
  classId: string
  date: string
  entries: Array<{
    studentId: string
    status: string
    remarks?: string
  }>
  timestamp: number
  syncAttempts: number
}

interface OfflineDB extends DBSchema {
  'pending-attendance': {
    key: string
    value: PendingAttendance
  }
}

let db: IDBPDatabase<OfflineDB> | null = null
let autoSyncInitialized = false

/**
 * Open or create the offline database
 */
export async function openOfflineDB(): Promise<IDBPDatabase<OfflineDB>> {
  if (db) {
    return db
  }

  db = await openDB<OfflineDB>('educore-offline', 1, {
    upgrade(db) {
      // Create pending attendance store
      if (!db.objectStoreNames.contains('pending-attendance')) {
        db.createObjectStore('pending-attendance', { keyPath: 'id' })
      }
    },
  })

  return db
}

/**
 * Save attendance record for offline syncing
 */
export async function saveAttendanceOffline(
  record: Omit<PendingAttendance, 'id' | 'timestamp' | 'syncAttempts'>
): Promise<string> {
  const database = await openOfflineDB()
  const id = `attendance-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`

  const pendingRecord: PendingAttendance = {
    ...record,
    id,
    timestamp: Date.now(),
    syncAttempts: 0,
  }

  await database.add('pending-attendance', pendingRecord)
  return id
}

/**
 * Get all pending attendance records
 */
export async function getPendingAttendance(): Promise<PendingAttendance[]> {
  const database = await openOfflineDB()
  return database.getAll('pending-attendance')
}

/**
 * Get count of pending attendance records
 */
export async function getOfflineStatus(): Promise<number> {
  const database = await openOfflineDB()
  return database.count('pending-attendance')
}

/**
 * Remove synced attendance record
 */
export async function removePendingAttendance(id: string): Promise<void> {
  const database = await openOfflineDB()
  await database.delete('pending-attendance', id)
}

/**
 * Sync all pending attendance records
 */
export async function syncPendingAttendance(): Promise<void> {
  const database = await openOfflineDB()
  const pending = await database.getAll('pending-attendance')

  if (pending.length === 0) {
    return
  }

  const maxRetries = 3
  const retryDelay = 1000 // 1 second

  for (const record of pending) {
    let syncAttempts = record.syncAttempts || 0
    let synced = false

    while (syncAttempts < maxRetries) {
      try {
        // Attempt to submit the attendance
        await apiClient.post('/attendance/submit', {
          classId: record.classId,
          date: record.date,
          entries: record.entries,
        })

        // If successful, remove from pending
        await database.delete('pending-attendance', record.id)
        synced = true
        break
      } catch (error) {
        syncAttempts++

        // Update attempt count
        if (syncAttempts < maxRetries) {
          const updated = { ...record, syncAttempts }
          await database.put('pending-attendance', updated)

          // Wait before retrying
          await new Promise((resolve) => setTimeout(resolve, retryDelay))
        } else {
          // Mark as failed after max retries
          const failed = { ...record, syncAttempts: maxRetries }
          await database.put('pending-attendance', failed)
        }
      }
    }

    if (!synced && syncAttempts >= maxRetries) {
      console.error('Failed to sync attendance record after maximum retries:', record.id)
    }
  }
}

/**
 * Check if there are pending records to sync
 */
export async function hasPendingAttendance(): Promise<boolean> {
  const database = await openOfflineDB()
  const count = await database.count('pending-attendance')
  return count > 0
}

/**
 * Clear all pending attendance (use with caution)
 */
export async function clearPendingAttendance(): Promise<void> {
  const database = await openOfflineDB()
  await database.clear('pending-attendance')
}

/**
 * Get pending attendance by class and date
 */
export async function getPendingAttendanceByClassDate(
  classId: string,
  date: string
): Promise<PendingAttendance | null> {
  const database = await openOfflineDB()
  const allPending = await database.getAll('pending-attendance')

  return (
    allPending.find((record) => record.classId === classId && record.date === date) ||
    null
  )
}

/**
 * Setup auto-sync on online event
 */
export function setupAutoSync(): void {
  if (autoSyncInitialized || typeof window === 'undefined') {
    return
  }

  autoSyncInitialized = true

  const handleOnline = async () => {
    try {
      await syncPendingAttendance()
    } catch (error) {
      console.error('Failed to auto-sync pending attendance:', error)
    }
  }

  // Check periodically if online
  let lastOnlineTime = Date.now()
  const checkInterval = setInterval(async () => {
    try {
      if (navigator.onLine && Date.now() - lastOnlineTime > 5000) {
        lastOnlineTime = Date.now()
        await syncPendingAttendance()
      }
    } catch (error) {
      console.error('Periodic attendance sync failed:', error)
    }
  }, 10000) // Check every 10 seconds

  // Also sync on online event
  window.addEventListener('online', handleOnline)

  // Clean up on page unload
  window.addEventListener('beforeunload', () => {
    clearInterval(checkInterval)
    window.removeEventListener('online', handleOnline)
  })
}
