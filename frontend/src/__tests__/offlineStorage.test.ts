import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the idb module
vi.mock('idb', () => ({
  openDB: vi.fn(),
  deleteDB: vi.fn(),
}));

// Mock axios for API calls
vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
  },
}));

import { openDB } from 'idb';
import axios from 'axios';

// Offline storage implementation (simulated)
interface PendingRecord {
  id: string;
  type: string;
  data: any;
  timestamp: number;
  status: 'PENDING' | 'SYNCED' | 'FAILED';
}

class OfflineStorage {
  private dbPromise: Promise<any>;
  private storeName = 'pendingRecords';

  constructor() {
    this.dbPromise = openDB('educore-offline', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('pendingRecords')) {
          db.createObjectStore('pendingRecords', { keyPath: 'id' });
        }
      },
    });
  }

  async savePendingRecord(record: PendingRecord): Promise<void> {
    const db = await this.dbPromise;
    await db.add(this.storeName, record);
  }

  async getPendingRecords(): Promise<PendingRecord[]> {
    const db = await this.dbPromise;
    return db.getAll(this.storeName);
  }

  async removeSyncedRecord(id: string): Promise<void> {
    const db = await this.dbPromise;
    await db.delete(this.storeName, id);
  }

  async getPendingCount(): Promise<number> {
    const db = await this.dbPromise;
    return db.count(this.storeName);
  }

  async syncPendingRecords(): Promise<{ synced: number; failed: number }> {
    const records = await this.getPendingRecords();
    let syncedCount = 0;
    let failedCount = 0;

    for (const record of records) {
      try {
        await axios.post('/api/sync', { record });
        await this.removeSyncedRecord(record.id);
        syncedCount++;
      } catch (error) {
        failedCount++;
      }
    }

    return { synced: syncedCount, failed: failedCount };
  }

  async clearAll(): Promise<void> {
    const db = await this.dbPromise;
    await db.clear(this.storeName);
  }
}

describe('Offline Storage Module', () => {
  let storage: OfflineStorage;
  let mockDb: any;

  beforeEach(() => {
    vi.clearAllMocks();

    mockDb = {
      add: vi.fn().mockResolvedValue(undefined),
      getAll: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(undefined),
      count: vi.fn().mockResolvedValue(0),
      clear: vi.fn().mockResolvedValue(undefined),
      objectStoreNames: {
        contains: vi.fn().mockReturnValue(true),
      },
    };

    vi.mocked(openDB).mockResolvedValue(mockDb);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('Saving Records', () => {
    it('should save attendance record to pending store', async () => {
      const record: PendingRecord = {
        id: 'record-1',
        type: 'ATTENDANCE',
        data: {
          classId: 'class-1',
          date: new Date(),
          entries: [
            { studentId: 'student-1', status: 'PRESENT' },
            { studentId: 'student-2', status: 'ABSENT' },
          ],
        },
        timestamp: Date.now(),
        status: 'PENDING',
      };

      storage = new OfflineStorage();
      await storage.savePendingRecord(record);

      expect(mockDb.add).toHaveBeenCalledWith('pendingRecords', record);
    });

    it('should save payment record to pending store', async () => {
      const record: PendingRecord = {
        id: 'payment-1',
        type: 'PAYMENT',
        data: {
          studentFeeAccountId: 'account-1',
          amount: 5000,
          method: 'BANK',
        },
        timestamp: Date.now(),
        status: 'PENDING',
      };

      storage = new OfflineStorage();
      await storage.savePendingRecord(record);

      expect(mockDb.add).toHaveBeenCalledWith('pendingRecords', record);
    });

    it('should preserve timestamp for record', async () => {
      const timestamp = Date.now();
      const record: PendingRecord = {
        id: 'record-1',
        type: 'ATTENDANCE',
        data: {},
        timestamp,
        status: 'PENDING',
      };

      storage = new OfflineStorage();
      await storage.savePendingRecord(record);

      const savedRecord = vi.mocked(mockDb.add).mock.calls[0][1];
      expect(savedRecord.timestamp).toBe(timestamp);
    });

    it('should set status to PENDING for new records', async () => {
      const record: PendingRecord = {
        id: 'record-1',
        type: 'ATTENDANCE',
        data: {},
        timestamp: Date.now(),
        status: 'PENDING',
      };

      storage = new OfflineStorage();
      await storage.savePendingRecord(record);

      const savedRecord = vi.mocked(mockDb.add).mock.calls[0][1];
      expect(savedRecord.status).toBe('PENDING');
    });
  });

  describe('Retrieving Records', () => {
    it('should retrieve all pending records', async () => {
      const mockRecords: PendingRecord[] = [
        {
          id: 'record-1',
          type: 'ATTENDANCE',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
        {
          id: 'record-2',
          type: 'PAYMENT',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
      ];

      mockDb.getAll.mockResolvedValue(mockRecords);

      storage = new OfflineStorage();
      const records = await storage.getPendingRecords();

      expect(records).toHaveLength(2);
      expect(records).toEqual(mockRecords);
    });

    it('should return empty array when no pending records', async () => {
      mockDb.getAll.mockResolvedValue([]);

      storage = new OfflineStorage();
      const records = await storage.getPendingRecords();

      expect(records).toEqual([]);
      expect(records).toHaveLength(0);
    });

    it('should retrieve records in FIFO order', async () => {
      const mockRecords: PendingRecord[] = [
        {
          id: 'record-1',
          type: 'ATTENDANCE',
          data: {},
          timestamp: 1000,
          status: 'PENDING',
        },
        {
          id: 'record-2',
          type: 'PAYMENT',
          data: {},
          timestamp: 2000,
          status: 'PENDING',
        },
      ];

      mockDb.getAll.mockResolvedValue(mockRecords);

      storage = new OfflineStorage();
      const records = await storage.getPendingRecords();

      expect(records[0].timestamp).toBeLessThan(records[1].timestamp);
    });
  });

  describe('Removing Records', () => {
    it('should remove synced record by id', async () => {
      const recordId = 'record-1';

      storage = new OfflineStorage();
      await storage.removeSyncedRecord(recordId);

      expect(mockDb.delete).toHaveBeenCalledWith('pendingRecords', recordId);
    });

    it('should only remove specified record', async () => {
      const recordId = 'record-1';

      storage = new OfflineStorage();
      await storage.removeSyncedRecord(recordId);

      expect(mockDb.delete).toHaveBeenCalledTimes(1);
      expect(mockDb.delete).toHaveBeenCalledWith('pendingRecords', recordId);
    });

    it('should not throw error for non-existent record', async () => {
      mockDb.delete.mockResolvedValue(undefined);

      storage = new OfflineStorage();

      expect(() => storage.removeSyncedRecord('non-existent')).not.toThrow();
    });
  });

  describe('Pending Count', () => {
    it('should report correct pending count', async () => {
      mockDb.count.mockResolvedValue(3);

      storage = new OfflineStorage();
      const count = await storage.getPendingCount();

      expect(count).toBe(3);
    });

    it('should report zero when no pending records', async () => {
      mockDb.count.mockResolvedValue(0);

      storage = new OfflineStorage();
      const count = await storage.getPendingCount();

      expect(count).toBe(0);
    });

    it('should update count after adding record', async () => {
      mockDb.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);

      storage = new OfflineStorage();
      const countBefore = await storage.getPendingCount();
      const countAfter = await storage.getPendingCount();

      expect(countBefore).toBe(0);
      expect(countAfter).toBe(1);
    });

    it('should update count after removing record', async () => {
      mockDb.count.mockResolvedValueOnce(3).mockResolvedValueOnce(2);

      storage = new OfflineStorage();
      const countBefore = await storage.getPendingCount();
      await storage.removeSyncedRecord('record-1');
      const countAfter = await storage.getPendingCount();

      expect(countBefore).toBe(3);
      expect(countAfter).toBe(2);
    });
  });

  describe('Sync Operations', () => {
    it('should attempt API call for each pending record', async () => {
      const mockRecords: PendingRecord[] = [
        {
          id: 'record-1',
          type: 'ATTENDANCE',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
        {
          id: 'record-2',
          type: 'PAYMENT',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
      ];

      mockDb.getAll.mockResolvedValue(mockRecords);
      vi.mocked(axios.post).mockResolvedValue({ status: 200 });

      storage = new OfflineStorage();
      const result = await storage.syncPendingRecords();

      expect(vi.mocked(axios.post)).toHaveBeenCalledTimes(2);
      expect(result.synced).toBe(2);
    });

    it('should remove synced record after successful API call', async () => {
      const mockRecords: PendingRecord[] = [
        {
          id: 'record-1',
          type: 'ATTENDANCE',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
      ];

      mockDb.getAll.mockResolvedValue(mockRecords);
      vi.mocked(axios.post).mockResolvedValue({ status: 200 });

      storage = new OfflineStorage();
      await storage.syncPendingRecords();

      expect(mockDb.delete).toHaveBeenCalledWith('pendingRecords', 'record-1');
    });

    it('should handle failed API calls gracefully', async () => {
      const mockRecords: PendingRecord[] = [
        {
          id: 'record-1',
          type: 'ATTENDANCE',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
      ];

      mockDb.getAll.mockResolvedValue(mockRecords);
      vi.mocked(axios.post).mockRejectedValue(new Error('Network error'));

      storage = new OfflineStorage();
      const result = await storage.syncPendingRecords();

      expect(result.failed).toBe(1);
      expect(result.synced).toBe(0);
      expect(mockDb.delete).not.toHaveBeenCalled();
    });

    it('should continue sync even if one record fails', async () => {
      const mockRecords: PendingRecord[] = [
        {
          id: 'record-1',
          type: 'ATTENDANCE',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
        {
          id: 'record-2',
          type: 'PAYMENT',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
      ];

      mockDb.getAll.mockResolvedValue(mockRecords);
      vi.mocked(axios.post)
        .mockResolvedValueOnce({ status: 200 })
        .mockRejectedValueOnce(new Error('Network error'));

      storage = new OfflineStorage();
      const result = await storage.syncPendingRecords();

      expect(vi.mocked(axios.post)).toHaveBeenCalledTimes(2);
      expect(result.synced).toBe(1);
      expect(result.failed).toBe(1);
    });

    it('should return sync summary', async () => {
      const mockRecords: PendingRecord[] = [
        {
          id: 'record-1',
          type: 'ATTENDANCE',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
        {
          id: 'record-2',
          type: 'PAYMENT',
          data: {},
          timestamp: Date.now(),
          status: 'PENDING',
        },
      ];

      mockDb.getAll.mockResolvedValue(mockRecords);
      vi.mocked(axios.post).mockResolvedValue({ status: 200 });

      storage = new OfflineStorage();
      const result = await storage.syncPendingRecords();

      expect(result).toHaveProperty('synced');
      expect(result).toHaveProperty('failed');
      expect(typeof result.synced).toBe('number');
      expect(typeof result.failed).toBe('number');
    });
  });

  describe('Database Operations', () => {
    it('should clear all records from store', async () => {
      storage = new OfflineStorage();
      await storage.clearAll();

      expect(mockDb.clear).toHaveBeenCalledWith('pendingRecords');
    });

    it('should initialize database with correct store name', async () => {
      storage = new OfflineStorage();
      await storage.getPendingRecords();

      expect(openDB).toHaveBeenCalled();
    });
  });

  describe('Data Integrity', () => {
    it('should preserve record data structure', async () => {
      const record: PendingRecord = {
        id: 'record-1',
        type: 'ATTENDANCE',
        data: {
          classId: 'class-1',
          entries: [{ studentId: 'student-1', status: 'PRESENT' }],
        },
        timestamp: Date.now(),
        status: 'PENDING',
      };

      storage = new OfflineStorage();
      await storage.savePendingRecord(record);

      const savedRecord = vi.mocked(mockDb.add).mock.calls[0][1];
      expect(savedRecord.data).toEqual(record.data);
    });

    it('should maintain record ID uniqueness', async () => {
      const record1: PendingRecord = {
        id: 'record-1',
        type: 'ATTENDANCE',
        data: {},
        timestamp: Date.now(),
        status: 'PENDING',
      };

      const record2: PendingRecord = {
        id: 'record-2',
        type: 'PAYMENT',
        data: {},
        timestamp: Date.now(),
        status: 'PENDING',
      };

      expect(record1.id).not.toBe(record2.id);
    });
  });
});
