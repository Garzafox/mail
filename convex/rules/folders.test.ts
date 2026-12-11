import { describe, expect, it } from 'vitest'
import { DAY_MS } from '../lib/time'
import { isTrashExpired, nextPlacement, trashCutoff } from './folders'

const NOW = 100 * DAY_MS

describe('nextPlacement', () => {
  it('archives only an inbox message', () => {
    expect(nextPlacement('archive', { folder: 'inbox', direction: 'inbound' }, NOW)).toEqual({
      folder: 'archive',
      trashedAt: undefined,
    })
    expect(nextPlacement('archive', { folder: 'sent', direction: 'outbound' }, NOW)).toBeNull()
    expect(nextPlacement('archive', { folder: 'trash', direction: 'inbound' }, NOW)).toBeNull()
  })

  it('trashes any message that is not in the trash and stamps the time', () => {
    for (const folder of ['inbox', 'sent', 'archive'] as const) {
      expect(nextPlacement('trash', { folder, direction: 'inbound' }, NOW)).toEqual({
        folder: 'trash',
        trashedAt: NOW,
      })
    }
    expect(nextPlacement('trash', { folder: 'trash', direction: 'inbound' }, NOW)).toBeNull()
  })

  it('restores by direction and only from trash or archive', () => {
    expect(nextPlacement('restore', { folder: 'trash', direction: 'inbound' }, NOW)).toEqual({
      folder: 'inbox',
      trashedAt: undefined,
    })
    expect(nextPlacement('restore', { folder: 'trash', direction: 'outbound' }, NOW)).toEqual({
      folder: 'sent',
      trashedAt: undefined,
    })
    expect(nextPlacement('restore', { folder: 'archive', direction: 'inbound' }, NOW)?.folder).toBe(
      'inbox',
    )
    expect(nextPlacement('restore', { folder: 'inbox', direction: 'inbound' }, NOW)).toBeNull()
    expect(nextPlacement('restore', { folder: 'sent', direction: 'outbound' }, NOW)).toBeNull()
  })
})

describe('trash retention', () => {
  it('expires a message after 30 days, not before', () => {
    expect(trashCutoff(NOW)).toBe(70 * DAY_MS)
    expect(isTrashExpired(70 * DAY_MS, NOW)).toBe(true)
    expect(isTrashExpired(70 * DAY_MS + 1, NOW)).toBe(false)
    expect(isTrashExpired(undefined, NOW)).toBe(false)
  })
})
