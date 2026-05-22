import { Prisma } from '@prisma/client';
import prisma from '../config/database.js';
import logger from './logger.js';

export enum AuditAction {
  CREATE = 'CREATE',
  READ = 'READ',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  LOGIN = 'LOGIN',
  LOGOUT = 'LOGOUT',
  EXPORT = 'EXPORT',
  IMPORT = 'IMPORT',
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
  UPLOAD = 'UPLOAD',
  DOWNLOAD = 'DOWNLOAD',
  PERMISSION_CHANGE = 'PERMISSION_CHANGE',
  PASSWORD_CHANGE = 'PASSWORD_CHANGE',
  STATUS_CHANGE = 'STATUS_CHANGE',
}

export interface AuditLogEntry {
  userId: string;
  action: AuditAction | string;
  entity: string;
  entityId: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

const toJsonValue = (details?: Record<string, unknown>): Prisma.InputJsonValue | undefined =>
  details === undefined ? undefined : (details as Prisma.InputJsonValue);

/**
 * Write an audit log entry to the database
 * This function is async but does not throw - failures are logged only
 */
export async function writeAuditLog(entry: AuditLogEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: entry.userId,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        details: toJsonValue(entry.details),
        ipAddress: entry.ipAddress || null,
        userAgent: entry.userAgent || null,
        createdAt: new Date(),
      },
    });
  } catch (error) {
    logger.error('Failed to write audit log', error, {
      userId: entry.userId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
    });
  }
}

/**
 * Batch write multiple audit log entries
 */
export async function batchAuditLog(entries: AuditLogEntry[]): Promise<void> {
  try {
    const data = entries.map((entry) => ({
      userId: entry.userId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      details: toJsonValue(entry.details),
      ipAddress: entry.ipAddress || null,
      userAgent: entry.userAgent || null,
      createdAt: new Date(),
    }));

    await prisma.auditLog.createMany({
      data,
      skipDuplicates: false,
    });
  } catch (error) {
    logger.error('Failed to batch write audit logs', error, {
      entryCount: entries.length,
    });
  }
}

/**
 * Retrieve audit logs with filtering and pagination
 */
export async function getAuditLogs(
  userId?: string,
  action?: string,
  entity?: string,
  take: number = 100,
  skip: number = 0,
) {
  try {
    const logs = await prisma.auditLog.findMany({
      where: {
        ...(userId && { userId }),
        ...(action && { action }),
        ...(entity && { entity }),
      },
      orderBy: {
        createdAt: 'desc',
      },
      take,
      skip,
    });

    return logs;
  } catch (error) {
    logger.error('Failed to retrieve audit logs', error);
    return [];
  }
}
