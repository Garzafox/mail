import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Id } from '../../../convex/_generated/dataModel'
import { z } from '../../global/zod.ts'
import type { SendPayload } from './composeModel.ts'

const useQuery = vi.fn<(...args: unknown[]) => unknown>()
const mutate = vi.fn<(args: unknown) => Promise<unknown>>()
const useMutation = vi.fn(() => mutate)

vi.mock('convex/react', () => ({ useQuery, useMutation }))

const { useInitialDraft, useSendHealth, useSendMail, useSendStatus, useUpload } =
  await import('./useCompose.ts')

const messageId = z.pipe(z.string(), z.custom<Id<'messages'>>()).parse('m1')
const storageId = z.pipe(z.string(), z.custom<Id<'_storage'>>()).parse('s1')
const TARGET = { messageDocId: messageId, mode: 'replyAll' } as const

const PAYLOAD: SendPayload = {
  sendKey: 'key-00000001',
  to: ['a@example.test'],
  cc: [],
  bcc: ['b@example.test'],
  subject: 'Hi',
  bodyText: 'Body',
  attachments: [{ storageId, fileName: 'a.txt' }],
}

beforeEach(() => {
  useQuery.mockReset()
  mutate.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useInitialDraft', () => {
  it('starts empty without a reply target and skips the query', () => {
    expect(renderHook(() => useInitialDraft(undefined)).result.current).toMatchObject({
      status: 'ready',
      draft: { to: [], subject: '' },
    })
    expect(useQuery).toHaveBeenCalledWith(expect.anything(), 'skip')
  })

  it('reports loading, missing and the reply draft', () => {
    useQuery.mockReturnValueOnce(undefined)
    expect(renderHook(() => useInitialDraft(TARGET)).result.current).toEqual({
      status: 'loading',
    })
    useQuery.mockReturnValueOnce(null)
    expect(renderHook(() => useInitialDraft(TARGET)).result.current).toEqual({
      status: 'missing',
    })
    useQuery.mockReturnValueOnce({
      recipients: { to: ['a@example.test'], cc: ['b@example.test'], bcc: [] },
      subject: 'Re: Plans',
    })
    expect(renderHook(() => useInitialDraft(TARGET)).result.current).toEqual({
      status: 'ready',
      draft: {
        to: ['a@example.test'],
        cc: ['b@example.test'],
        bcc: [],
        subject: 'Re: Plans',
        bodyText: '',
      },
    })
    expect(useQuery).toHaveBeenLastCalledWith(expect.anything(), TARGET)
  })
})

describe('useSendMail', () => {
  it('sends a new message without replyTo', async () => {
    mutate.mockResolvedValue({ messageDocId: messageId, replayed: false })
    const send = renderHook(() => useSendMail(undefined)).result.current
    await send(PAYLOAD)
    expect(mutate).toHaveBeenCalledWith({ ...PAYLOAD })
  })

  it('adds the parent id for a reply', async () => {
    mutate.mockResolvedValue({ messageDocId: messageId, replayed: false })
    await renderHook(() => useSendMail(TARGET)).result.current(PAYLOAD)
    expect(mutate).toHaveBeenCalledWith({ ...PAYLOAD, replyTo: messageId })
  })
})

describe('useUpload', () => {
  it('posts the file to the upload URL and returns the storage id', async () => {
    mutate.mockResolvedValue('https://a.convex.cloud/api/storage/upload?token=t')
    const fetch = vi.fn(() => Promise.resolve(Response.json({ storageId: 's1' })))
    vi.stubGlobal('fetch', fetch)
    const upload = renderHook(() => useUpload()).result.current
    await expect(upload(new File(['x'], 'a.txt', { type: 'text/plain' }))).resolves.toBe('s1')
    expect(fetch).toHaveBeenCalledWith(
      'https://a.convex.cloud/api/storage/upload?token=t',
      expect.objectContaining({ method: 'POST', headers: { 'Content-Type': 'text/plain' } }),
    )
  })

  it('fails on an upload error and uses a generic type for a file without one', async () => {
    mutate.mockResolvedValue('https://a.convex.cloud/upload')
    const fetch = vi.fn(() => Promise.resolve(new Response('', { status: 500 })))
    vi.stubGlobal('fetch', fetch)
    const upload = renderHook(() => useUpload()).result.current
    await expect(upload(new File(['x'], 'a'))).rejects.toThrow('upload-failed')
    expect(fetch).toHaveBeenCalledWith(
      'https://a.convex.cloud/upload',
      expect.objectContaining({ headers: { 'Content-Type': 'application/octet-stream' } }),
    )
  })
})

describe('useSendHealth', () => {
  it('keeps only the send fields, and is undefined while it loads', () => {
    useQuery.mockReturnValueOnce(undefined)
    expect(renderHook(() => useSendHealth()).result.current).toBeUndefined()
    useQuery.mockReturnValueOnce({ sendOn: true, sentToday: 4, sendsPerDay: 100, badSends: 9 })
    expect(renderHook(() => useSendHealth()).result.current).toEqual({
      sendOn: true,
      sentToday: 4,
      sendsPerDay: 100,
    })
  })
})

describe('useSendStatus', () => {
  it('returns the live status, or undefined while it loads or when it is gone', () => {
    useQuery.mockReturnValueOnce({ deliveryStatus: 'sent', deliveryError: null })
    expect(renderHook(() => useSendStatus(messageId)).result.current).toEqual({
      deliveryStatus: 'sent',
      deliveryError: null,
    })
    useQuery.mockReturnValueOnce(null)
    expect(renderHook(() => useSendStatus(messageId)).result.current).toBeUndefined()
  })
})
