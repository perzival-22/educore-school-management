import { describe, expect, it } from 'vitest'
import { normalizeCollection, normalizePaginatedResponse } from '@/lib/pagination'

describe('pagination normalization', () => {
  it('normalizes sibling pagination metadata', () => {
    const result = normalizePaginatedResponse<{ id: string }>({
      success: true,
      data: [{ id: 'student-1' }, { id: 'student-2' }],
      pagination: {
        page: 2,
        limit: 10,
        total: 25,
        pages: 3,
      },
    })

    expect(result.items).toHaveLength(2)
    expect(result.pagination.page).toBe(2)
    expect(result.pagination.pages).toBe(3)
    expect(result.pagination.total).toBe(25)
    expect(result.pagination.hasNext).toBe(true)
    expect(result.pagination.hasPrevious).toBe(true)
  })

  it('normalizes nested collections and pagination', () => {
    const result = normalizePaginatedResponse<{ id: string }>({
      success: true,
      data: {
        admissions: [{ id: 'admission-1' }],
        pagination: {
          page: 1,
          limit: 5,
          total: 1,
          pages: 1,
        },
      },
    }, {
      collectionKeys: ['admissions'],
    })

    expect(result.items).toEqual([{ id: 'admission-1' }])
    expect(result.pagination.page).toBe(1)
    expect(result.pagination.hasNext).toBe(false)
  })

  it('falls back safely when pagination metadata is missing', () => {
    const result = normalizePaginatedResponse<{ id: string }>({
      success: true,
      data: {
        comments: [{ id: 'comment-1' }, { id: 'comment-2' }],
      },
    }, {
      collectionKeys: ['comments'],
    })

    expect(result.items).toHaveLength(2)
    expect(result.pagination.total).toBe(2)
    expect(result.pagination.page).toBe(1)
    expect(result.pagination.pages).toBe(1)
  })

  it('finds array payloads with normalizeCollection', () => {
    const result = normalizeCollection<{ id: string }>(
      {
        flags: [{ id: 'flag-1' }],
      },
      ['flags']
    )

    expect(result).toEqual([{ id: 'flag-1' }])
  })
})
