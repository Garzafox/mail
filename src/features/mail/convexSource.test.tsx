import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const convex = vi.hoisted(() => ({
  paginated: vi.fn(),
  query: vi.fn(),
  mutation: vi.fn(),
}))

vi.mock('convex/react', () => ({
  usePaginatedQuery: convex.paginated,
  useQuery: convex.query,
  useMutation: () => convex.mutation,
}))

const { convexSource } = await import('./convexSource.ts')

const doc = {
  _id: 'doc1',
  threadId: 'root@example.test',
  direction: 'inbound',
  folder: 'inbox',
  from: 'a@example.test',
  fromName: 'Ada',
  to: ['owner@example.test'],
  cc: [],
  subject: 'Hello',
  snippet: 'Hi',
  sortAt: 5,
  isRead: false,
  attachmentCount: 1,
  bodyText: 'Body',
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('convexSource.useHealth', () => {
  it('is loading, then ready with the query result', () => {
    convex.query.mockReturnValueOnce(undefined)
    expect(renderHook(() => convexSource.useHealth()).result.current).toEqual({
      status: 'loading',
    })
    const health = { sendOn: true }
    convex.query.mockReturnValueOnce(health)
    expect(renderHook(() => convexSource.useHealth()).result.current).toEqual({
      status: 'ready',
      health,
    })
  })
})

describe('convexSource.useList', () => {
  it('is loading on the first page', () => {
    convex.paginated.mockReturnValue({ results: [], status: 'LoadingFirstPage', loadMore: vi.fn() })
    expect(renderHook(() => convexSource.useList('inbox', false)).result.current).toEqual({
      status: 'loading',
    })
  })

  it('maps a page and pages on request, with a bound', () => {
    const loadMore = vi.fn()
    convex.paginated.mockReturnValue({ results: [doc], status: 'CanLoadMore', loadMore })
    const { result } = renderHook(() => convexSource.useList('inbox', false))
    expect(convex.paginated.mock.calls[0]?.[1]).toEqual({ folder: 'inbox' })
    expect(convex.paginated.mock.calls[0]?.[2]).toEqual({ initialNumItems: 50 })
    if (result.current.status !== 'ready') throw new Error('not ready')
    expect(result.current.items[0]).toMatchObject({ key: 'doc1', subject: 'Hello', isRead: false })
    expect(result.current.items[0]).not.toHaveProperty('bodyText')
    expect(result.current.canLoadMore).toBe(true)
    result.current.loadMore()
    expect(loadMore).toHaveBeenCalledWith(50)
  })

  it('asks for unread mail only when the filter is on', () => {
    convex.paginated.mockReturnValue({ results: [], status: 'LoadingFirstPage', loadMore: vi.fn() })
    renderHook(() => convexSource.useList('inbox', true))
    expect(convex.paginated.mock.calls[0]?.[1]).toEqual({ folder: 'inbox', unreadOnly: true })
  })

  it('reports a page that is loading', () => {
    convex.paginated.mockReturnValue({ results: [], status: 'LoadingMore', loadMore: vi.fn() })
    const { result } = renderHook(() => convexSource.useList('sent', false))
    expect(result.current).toMatchObject({ status: 'ready', loadingMore: true, canLoadMore: false })
  })
})

describe('convexSource.useUnreadCount', () => {
  it('is zero while it loads and then follows the query', () => {
    convex.query.mockReturnValue(undefined)
    expect(renderHook(() => convexSource.useUnreadCount()).result.current).toEqual({
      count: 0,
      capped: false,
    })
    convex.query.mockReturnValue({ count: 3, capped: true })
    expect(renderHook(() => convexSource.useUnreadCount()).result.current).toEqual({
      count: 3,
      capped: true,
    })
  })
})

describe('convexSource.useThread', () => {
  it('skips the query for a bad id and reports missing', () => {
    convex.query.mockReturnValue(undefined)
    const { result } = renderHook(() => convexSource.useThread('bad id'))
    expect(convex.query.mock.calls[0]?.[1]).toBe('skip')
    expect(result.current).toEqual({ status: 'missing' })
  })

  it('is loading, then missing for null, then ready', () => {
    convex.query.mockReturnValue(undefined)
    expect(renderHook(() => convexSource.useThread('root@example.test')).result.current).toEqual({
      status: 'loading',
    })
    convex.query.mockReturnValue(null)
    expect(renderHook(() => convexSource.useThread('root@example.test')).result.current).toEqual({
      status: 'missing',
    })
    convex.query.mockReturnValue({
      thread: { subject: 'Hello', unreadCount: 1 },
      messages: [
        {
          message: doc,
          attachments: [
            {
              _id: 'att1',
              fileName: 'a.pdf',
              contentType: 'application/pdf',
              size: 3,
              status: 'stored',
            },
          ],
          bodyTextInFile: false,
          bodyHtmlInFile: true,
        },
      ],
    })
    const { result } = renderHook(() => convexSource.useThread('root@example.test'))
    if (result.current.status !== 'ready') throw new Error('not ready')
    expect(result.current.subject).toBe('Hello')
    expect(result.current.messages[0]).toMatchObject({
      key: 'doc1',
      body: { text: 'Body', messageId: 'doc1', textInFile: false, htmlInFile: true },
      attachments: [{ id: 'att1', fileName: 'a.pdf' }],
    })
  })
})

describe('convexSource.useActions', () => {
  it('calls the mutations with the branded thread id and the folder', async () => {
    convex.mutation.mockResolvedValue(1)
    const { result } = renderHook(() => convexSource.useActions())
    await result.current.markThreadRead('root@example.test')
    await result.current.archive('root@example.test', 'inbox')
    await result.current.trash('root@example.test', 'archive')
    await result.current.restore('root@example.test', 'trash')
    expect(convex.mutation.mock.calls).toEqual([
      [{ threadId: 'root@example.test' }],
      [{ threadId: 'root@example.test', from: 'inbox' }],
      [{ threadId: 'root@example.test', from: 'archive' }],
      [{ threadId: 'root@example.test', from: 'trash' }],
    ])
  })

  it('marks a thread unread and runs a bulk action with valid ids only', async () => {
    convex.mutation.mockResolvedValue(1)
    const { result } = renderHook(() => convexSource.useActions())
    await result.current.markThreadUnread('root@example.test')
    await result.current.bulk('trash', ['a@example.test', 'not an id'], 'inbox')
    await result.current.bulk('archive', ['not an id'], 'inbox')
    expect(convex.mutation.mock.calls).toEqual([
      [{ threadId: 'root@example.test' }],
      [{ threadIds: ['a@example.test'], from: 'inbox', action: 'trash' }],
    ])
  })

  it('does not call a mutation for a bad thread id', async () => {
    const { result } = renderHook(() => convexSource.useActions())
    await result.current.markThreadRead('not an id')
    await result.current.markThreadUnread('not an id')
    await result.current.archive('not an id', 'inbox')
    expect(convex.mutation).not.toHaveBeenCalled()
  })

  it('refuses a download without a session token', async () => {
    const { result } = renderHook(() => convexSource.useActions())
    await expect(
      result.current.download({
        id: 'a',
        fileName: 'a.pdf',
        contentType: 'x',
        size: 1,
        status: 'stored',
      }),
    ).rejects.toThrow()
  })
})
