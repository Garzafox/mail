import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MessageList } from './MessageList.tsx'
import type { ListState, MessageSummary } from './types.ts'

const NOW = 1_800_000_000_000

function item(key: string, extra: Partial<MessageSummary> = {}): MessageSummary {
  return {
    key,
    threadId: `${key}@example.test`,
    direction: 'inbound',
    from: `${key}@example.test`,
    fromName: undefined,
    to: ['owner@example.test'],
    subject: `Subject ${key}`,
    snippet: `Snippet ${key}`,
    sortAt: NOW - 1000,
    isRead: true,
    attachmentCount: 0,
    ...extra,
  }
}

function ready(
  items: MessageSummary[],
  more: Partial<{ canLoadMore: boolean; loadingMore: boolean }> = {},
): ListState {
  return {
    status: 'ready',
    items,
    canLoadMore: false,
    loadingMore: false,
    loadMore: vi.fn(),
    ...more,
  }
}

function show(state: ListState, onOpen = vi.fn(), currentThreadId?: string) {
  render(
    <MessageList
      folder="inbox"
      state={state}
      currentThreadId={currentThreadId}
      onOpen={onOpen}
      now={NOW}
      zone="UTC"
    />,
  )
  return onOpen
}

describe('MessageList states', () => {
  it('announces loading', () => {
    show({ status: 'loading' })
    expect(screen.getByRole('status')).toHaveTextContent('Loading messages')
  })

  it.each([
    ['inbox', /No mail in the inbox/],
    ['sent', /no mail yet/],
    ['archive', /archive is empty/],
    ['trash', /trash is empty.*30 days/],
  ] as const)('shows the empty text of %s', (folder, text) => {
    render(
      <MessageList
        folder={folder}
        state={ready([])}
        currentThreadId={undefined}
        onOpen={vi.fn()}
        now={NOW}
        zone="UTC"
      />,
    )
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('MessageList items', () => {
  it('names the list by folder and shows sender, subject, snippet and attachments', () => {
    show(ready([item('a', { fromName: 'Ada', attachmentCount: 2 })]))
    expect(screen.getByRole('listbox', { name: 'Inbox messages' })).toBeInTheDocument()
    expect(screen.getByText('Ada')).toBeInTheDocument()
    expect(screen.getByText('Subject a')).toBeInTheDocument()
    expect(screen.getByText('Snippet a')).toBeInTheDocument()
    expect(screen.getByText('2 attachments')).toBeInTheDocument()
  })

  it('marks an unread message in text and not only in color', () => {
    show(ready([item('a', { isRead: false }), item('b')]))
    const [first, second] = screen.getAllByRole('option')
    expect(first).toHaveTextContent('Unread.')
    expect(first).toHaveAttribute('data-unread')
    expect(second).not.toHaveTextContent('Unread.')
  })

  it('shows the delivery status of a sent message in text', () => {
    show(
      ready([
        item('a', { direction: 'outbound', to: ['x@example.test'], deliveryStatus: 'bounced' }),
        item('b', { deliveryStatus: 'delivered' }),
      ]),
    )
    expect(screen.getByText('Bounced')).toHaveAttribute('data-tone', 'bad')
    expect(screen.queryByText('Delivered')).not.toBeInTheDocument()
    expect(screen.getAllByRole('option')[0]).toHaveAccessibleName(/Bounced$/)
  })

  it('shows the recipient for a sent message', () => {
    show(ready([item('a', { direction: 'outbound', to: ['x@example.test'] })]))
    expect(screen.getByText('To x@example.test')).toBeInTheDocument()
  })

  it('marks the open conversation', () => {
    show(ready([item('a'), item('b')]), vi.fn(), 'b@example.test')
    const [first, second] = screen.getAllByRole('option')
    expect(first).not.toHaveAttribute('data-current')
    expect(second).toHaveAttribute('data-current')
  })
})

describe('MessageList keyboard and pointer', () => {
  it('opens a message with the pointer', () => {
    const onOpen = show(ready([item('a'), item('b')]))
    fireEvent.click(screen.getByText('Subject b'))
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ key: 'b' }))
  })

  it('moves with the arrow keys and opens with Enter', () => {
    const onOpen = show(ready([item('a'), item('b'), item('c')]))
    const list = screen.getByRole('listbox')
    list.focus()
    const [first, second] = screen.getAllByRole('option')
    if (!first || !second) throw new Error('missing options')
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(second)
    fireEvent.keyDown(second, { key: 'Enter' })
    fireEvent.keyUp(second, { key: 'Enter' })
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ key: 'b' }))
  })
})

describe('MessageList paging', () => {
  it('has no button on the last page', () => {
    show(ready([item('a')]))
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('loads the next page on request', () => {
    const state = ready([item('a')], { canLoadMore: true })
    show(state)
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    if (state.status === 'ready') expect(state.loadMore).toHaveBeenCalledTimes(1)
  })

  it('disables the button while a page loads', () => {
    show(ready([item('a')], { loadingMore: true }))
    expect(screen.getByRole('button', { name: 'Loading' })).toBeDisabled()
  })
})

describe('MessageList selection', () => {
  it('selects with a click instead of opening, and selects all with the keyboard', () => {
    const onChange = vi.fn()
    const onOpen = vi.fn()
    render(
      <MessageList
        folder="inbox"
        state={ready([item('a'), item('b')])}
        currentThreadId={undefined}
        onOpen={onOpen}
        now={NOW}
        zone="UTC"
        selection={{ keys: new Set(), onChange }}
      />,
    )
    fireEvent.click(screen.getByText('Subject a'))
    expect(onChange).toHaveBeenLastCalledWith(new Set(['a']))
    expect(onOpen).not.toHaveBeenCalled()
    const list = screen.getByRole('listbox')
    list.focus()
    fireEvent.keyDown(list, { key: 'a', ctrlKey: true })
    expect(onChange).toHaveBeenLastCalledWith(new Set(['a', 'b']))
  })

  it('says that no unread mail is left when the filter finds none', () => {
    render(
      <MessageList
        folder="inbox"
        state={ready([])}
        currentThreadId={undefined}
        onOpen={vi.fn()}
        now={NOW}
        zone="UTC"
        unreadOnly
      />,
    )
    expect(screen.getByText('No unread mail in this folder.')).toBeInTheDocument()
  })
})
