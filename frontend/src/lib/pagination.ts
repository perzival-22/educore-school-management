import { ApiResponse, PaginatedApiResponse, PaginatedResponse, PaginationMeta } from '@/types'

interface NormalizePaginatedOptions {
  collectionKeys?: string[]
  fallbackPage?: number
  fallbackLimit?: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function toNumber(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }

  return fallback
}

export function normalizeCollection<T>(
  value: unknown,
  collectionKeys: string[] = []
): T[] {
  if (Array.isArray(value)) {
    return value as T[]
  }

  if (!isRecord(value)) {
    return []
  }

  const preferredKeys = ['items', 'rows', 'results', 'data', ...collectionKeys]

  for (const key of preferredKeys) {
    const candidate = value[key]
    if (Array.isArray(candidate)) {
      return candidate as T[]
    }
  }

  for (const [key, candidate] of Object.entries(value)) {
    if (key === 'pagination') {
      continue
    }

    if (Array.isArray(candidate)) {
      return candidate as T[]
    }
  }

  return []
}

export function normalizePaginationMeta(
  value: unknown,
  itemCount = 0,
  options: Pick<NormalizePaginatedOptions, 'fallbackLimit' | 'fallbackPage'> = {}
): PaginationMeta {
  const record = isRecord(value) ? value : {}
  const page = Math.max(1, toNumber(record.page, options.fallbackPage ?? 1))
  const limit = Math.max(
    0,
    toNumber(
      record.limit ?? record.pageSize ?? record.perPage,
      options.fallbackLimit ?? itemCount
    )
  )
  const total = Math.max(
    0,
    toNumber(record.total ?? record.totalCount ?? record.count, itemCount)
  )
  const pages = Math.max(
    1,
    toNumber(
      record.pages,
      limit > 0 ? Math.ceil(total / limit) || 1 : total > 0 ? 1 : 1
    )
  )
  const nextPage =
    record.nextPage === null
      ? null
      : toNumber(record.nextPage, page < pages ? page + 1 : 0) || null
  const previousPage =
    record.previousPage === null || record.prevPage === null
      ? null
      : toNumber(record.previousPage ?? record.prevPage, page > 1 ? page - 1 : 0) || null
  const hasNext =
    typeof record.hasNext === 'boolean'
      ? record.hasNext
      : nextPage !== null || page < pages
  const hasPrevious =
    typeof record.hasPrevious === 'boolean'
      ? record.hasPrevious
      : typeof record.hasPrev === 'boolean'
        ? record.hasPrev
        : previousPage !== null || page > 1

  return {
    total,
    page,
    limit,
    pages,
    count: Math.max(0, toNumber(record.count, itemCount)),
    pageSize: Math.max(0, toNumber(record.pageSize ?? record.limit, limit)),
    hasNext,
    hasPrevious,
    nextPage,
    previousPage,
    nextCursor:
      typeof record.nextCursor === 'string' && record.nextCursor.length > 0
        ? record.nextCursor
        : null,
    previousCursor:
      typeof record.previousCursor === 'string' && record.previousCursor.length > 0
        ? record.previousCursor
        : typeof record.prevCursor === 'string' && record.prevCursor.length > 0
          ? record.prevCursor
          : null,
  }
}

export function normalizePaginatedResponse<T>(
  response: PaginatedApiResponse<T> | (ApiResponse<unknown> & { pagination?: unknown }),
  options: NormalizePaginatedOptions = {}
): PaginatedResponse<T> {
  const items = normalizeCollection<T>(response.data, options.collectionKeys)
  const nestedPagination =
    isRecord(response.data) && isRecord(response.data.pagination)
      ? response.data.pagination
      : undefined

  return {
    items,
    pagination: normalizePaginationMeta(response.pagination ?? nestedPagination, items.length, {
      fallbackPage: options.fallbackPage,
      fallbackLimit: options.fallbackLimit,
    }),
  }
}

export function createEmptyPage<T>(): PaginatedResponse<T> {
  return {
    items: [],
    pagination: normalizePaginationMeta(undefined, 0),
  }
}
