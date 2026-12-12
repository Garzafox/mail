import { ConvexError } from 'convex/values'
import { describe, expect, it } from 'vitest'
import {
  addAddresses,
  errorCodeOf,
  errorText,
  fitsAttachments,
  formatBytes,
  newSendKey,
  recipientCount,
  splitAddresses,
  StorageIdSchema,
  totalBytes,
  UNKNOWN_ERROR,
  type AttachedFile,
} from './composeModel.ts'

const file = (size: number): AttachedFile => ({ key: 'k', fileName: 'f', size, state: 'ready' })
const picked = (size: number) => new File([new Uint8Array(size)], 'x.bin')

describe('splitAddresses', () => {
  it('splits on commas, semicolons and spaces, and lowercases', () => {
    expect(splitAddresses(' A@Example.test, <b@example.test>;nope  c@example.test ')).toEqual({
      valid: ['a@example.test', 'b@example.test', 'c@example.test'],
      invalid: ['nope'],
    })
    expect(splitAddresses('')).toEqual({ valid: [], invalid: [] })
  })
})

describe('list helpers', () => {
  it('adds each address once', () => {
    expect(addAddresses(['a@example.test'], ['a@example.test', 'b@example.test'])).toEqual([
      'a@example.test',
      'b@example.test',
    ])
  })

  it('counts recipients and bytes', () => {
    expect(recipientCount({ to: ['a'], cc: ['b'], bcc: ['c'], subject: '', bodyText: '' })).toBe(3)
    expect(totalBytes([file(2), file(3)])).toBe(5)
  })

  it('accepts files up to 20 MB in total and 20 files', () => {
    const limit = 20 * 1024 * 1024
    expect(fitsAttachments([file(limit - 10)], [picked(10)])).toBe(true)
    expect(fitsAttachments([file(limit - 10)], [picked(11)])).toBe(false)
    expect(
      fitsAttachments(
        Array.from({ length: 20 }, () => file(1)),
        [picked(1)],
      ),
    ).toBe(false)
  })
})

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [1536, '1.5 KB'],
    [20 * 1024 * 1024, '20 MB'],
    [5 * 1024 * 1024 * 1024, '5120 MB'],
  ])('formats %i as %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text)
  })
})

describe('error text', () => {
  it('maps a known code and hides an unknown error', () => {
    expect(errorCodeOf(new ConvexError({ code: 'DAILY_CAP' }))).toBe('DAILY_CAP')
    expect(errorText(new ConvexError({ code: 'DAILY_CAP' }))).toContain('100 messages')
    expect(errorText(new ConvexError({ code: 'NEW_CODE' }))).toBe(UNKNOWN_ERROR)
    expect(errorText(new ConvexError({ code: 7 }))).toBe(UNKNOWN_ERROR)
    expect(errorText(new ConvexError('text'))).toBe(UNKNOWN_ERROR)
    expect(errorText(new Error('boom'))).toBe(UNKNOWN_ERROR)
  })
})

describe('ids', () => {
  it('reads the storage id of an upload answer', () => {
    expect(StorageIdSchema.parse({ storageId: 'abc' }).storageId).toBe('abc')
    expect(StorageIdSchema.safeParse({}).success).toBe(false)
  })

  it('makes a new send key each time', () => {
    expect(newSendKey()).not.toBe(newSendKey())
    expect(newSendKey()).toMatch(/^[0-9a-f-]{36}$/)
  })
})
