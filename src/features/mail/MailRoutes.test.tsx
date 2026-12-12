import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const session = vi.hoisted((): { token: string | null } => ({ token: null }))

vi.mock('@tanstack/react-start', () => ({ getGlobalStartContext: () => ({ nonce: undefined }) }))

vi.mock('../../global/session.ts', () => ({ getAuthToken: () => Promise.resolve(session.token) }))

const { createAppRouter } = await import('../../router.tsx')
const { resetSample } = await import('./sampleSource.ts')

function open(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) })
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  session.token = null
  resetSample()
})

const options = () => within(screen.getByRole('listbox')).getAllByRole('option')

describe('the folder routes', () => {
  it('lists unread mail first by time and marks the inbox as current', async () => {
    open('/sample/mail/inbox')
    await screen.findByRole('listbox', { name: 'Inbox messages' })
    const names = ['Ada Example', 'Grace Example', 'Alan Example', 'Promo Weekly', 'Edsger Example']
    options().forEach((option, i) => {
      expect(option).toHaveTextContent(names[i] ?? 'missing')
    })
    expect(options()).toHaveLength(names.length)
    expect(screen.getByText(/Sample data/)).toBeInTheDocument()
  })

  it('links to the compose page in the app tree only', async () => {
    session.token = 'test-token'
    open('/mail/inbox')
    expect(await screen.findByRole('link', { name: 'New message' })).toHaveAttribute(
      'href',
      '/compose',
    )
  })

  it('has no compose link in the sample tree', async () => {
    open('/sample/mail/inbox')
    await screen.findByRole('listbox', { name: 'Inbox messages' })
    expect(screen.queryByRole('link', { name: 'New message' })).toBeNull()
  })

  it('links the four folders and marks the current one', async () => {
    open('/sample/mail/sent')
    const nav = await screen.findByRole('navigation', { name: 'Folders' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Inbox3 unread', 'Sent', 'Archive', 'Trash'])
    expect(within(nav).getByRole('link', { name: 'Sent' })).toHaveAttribute('aria-current', 'page')
    expect(await screen.findByText('To edsger@example.test')).toBeInTheDocument()
  })

  it('shows the empty trash text', async () => {
    open('/sample/mail/trash')
    expect(await screen.findByText(/The trash is empty/)).toBeInTheDocument()
  })

  it('shows a clear text for an unknown folder', async () => {
    open('/sample/mail/spam')
    expect(await screen.findByText(/does not exist/i)).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('the conversation route', () => {
  it('opens a conversation from the list and marks it read', async () => {
    const router = open('/sample/mail/inbox')
    fireEvent.click(within(await screen.findByRole('listbox')).getByText('Lunch on Friday'))
    expect(await screen.findByRole('heading', { level: 2, name: 'Lunch on Friday' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/sample/mail/inbox/t1%40example.test')
    expect(
      within(screen.getByRole('article')).getByText(/free for lunch on Friday/),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(options()[0]).not.toHaveTextContent('Unread.')
    })
  })

  it('shows both messages of a conversation in time order with their direction', async () => {
    open('/sample/mail/inbox/t5%40example.test')
    const article = await screen.findByRole('article')
    const cards = within(article).getAllByRole('region', { name: /Message from/ })
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('Edsger Example')
    expect(cards[1]).toHaveTextContent('owner@example.test')
  })

  it('has no Reply link in the sample tree', async () => {
    open('/sample/mail/inbox/t1%40example.test')
    await screen.findByRole('heading', { level: 2, name: 'Lunch on Friday' })
    expect(screen.queryByRole('link', { name: 'Reply' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Reply all' })).toBeNull()
  })

  it('shows a clear text for a conversation that does not exist', async () => {
    open('/sample/mail/inbox/nope%40example.test')
    expect(await screen.findByText(/This conversation does not exist/)).toHaveAttribute(
      'role',
      'alert',
    )
    expect(screen.getByRole('link', { name: 'Back to inbox' })).toBeInTheDocument()
  })

  it('archives a conversation, returns to the list and announces it', async () => {
    const router = open('/sample/mail/inbox/t3%40example.test')
    fireEvent.click(await screen.findByRole('button', { name: 'Archive' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sample/mail/inbox')
    })
    expect(await screen.findByText('Moved to the archive.')).toBeInTheDocument()
    expect(screen.queryByText('Build is green')).toBeNull()
    router
      .navigate({ to: '/sample/mail/$folder/{-$threadId}', params: { folder: 'archive' } })
      .catch(() => undefined)
    expect(await screen.findByText('Build is green')).toBeInTheDocument()
  })

  it('moves a conversation to the trash and back', async () => {
    const router = open('/sample/mail/inbox/t3%40example.test')
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(
      await screen.findByText(/Moved to the trash\. The app deletes it after 30 days/),
    ).toBeInTheDocument()
    router
      .navigate({
        to: '/sample/mail/$folder/{-$threadId}',
        params: { folder: 'trash', threadId: 't3@example.test' },
      })
      .catch(() => undefined)
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    fireEvent.click(await screen.findByRole('button', { name: 'Move back' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sample/mail/trash')
    })
  })

  it('offers a download for each stored attachment', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    open('/sample/mail/inbox/t2%40example.test')
    const list = await screen.findByRole('region', { name: 'Attachments' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByText('471 KB')).toBeInTheDocument()
    fireEvent.click(within(list).getByRole('button', { name: 'Download report-q4.pdf' }))
    await waitFor(() => {
      expect(click).toHaveBeenCalledTimes(1)
    })
  })
})

describe('the list controls', () => {
  const unreadSubjects = ['Lunch on Friday', 'Draft of the quarterly report', 'Your weekly digest']

  it('shows the unread count in the inbox tab', async () => {
    open('/sample/mail/inbox')
    const nav = await screen.findByRole('navigation', { name: 'Folders' })
    expect(within(nav).getByRole('link', { name: /^Inbox/ })).toHaveTextContent('3 unread')
  })

  it('shows only unread mail while the filter is on', async () => {
    open('/sample/mail/inbox')
    await screen.findByRole('listbox')
    fireEvent.click(screen.getByRole('button', { name: 'Unread only' }))
    expect(screen.getByRole('button', { name: 'Unread only' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(options()).toHaveLength(unreadSubjects.length)
    fireEvent.click(screen.getByRole('button', { name: 'Unread only' }))
    expect(options().length).toBeGreaterThan(unreadSubjects.length)
  })

  it('says so when the unread filter finds nothing', async () => {
    open('/sample/mail/sent')
    await screen.findByRole('listbox')
    fireEvent.click(screen.getByRole('button', { name: 'Unread only' }))
    expect(await screen.findByText('No unread mail in this folder.')).toBeInTheDocument()
  })

  it('archives the selected conversations and announces the count', async () => {
    open('/sample/mail/inbox')
    await screen.findByRole('listbox')
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    expect(screen.getByRole('button', { name: 'Archive' })).toBeDisabled()
    fireEvent.click(screen.getByText('Lunch on Friday'))
    fireEvent.click(screen.getByText('Draft of the quarterly report'))
    expect(screen.getByText('2 selected')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    expect(await screen.findByText('2 conversations moved to the archive.')).toBeInTheDocument()
    expect(screen.queryByText('Lunch on Friday')).toBeNull()
    expect(screen.getByText('0 selected')).toBeInTheDocument()
  })

  it('moves the selected conversations to the trash', async () => {
    open('/sample/mail/inbox')
    await screen.findByRole('listbox')
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getByText('Lunch on Friday'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText(/1 conversations moved to the trash/)).toBeInTheDocument()
  })

  it('marks the selected conversations unread and updates the count', async () => {
    open('/sample/mail/inbox')
    await screen.findByRole('listbox')
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getByText('Build is green'))
    fireEvent.click(screen.getByRole('button', { name: 'Mark unread' }))
    expect(await screen.findByText('1 conversations marked unread.')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Folders' })
    expect(within(nav).getByRole('link', { name: /^Inbox/ })).toHaveTextContent('4 unread')
  })

  it('marks an open conversation unread and returns to the list', async () => {
    const router = open('/sample/mail/inbox/t3%40example.test')
    fireEvent.click(await screen.findByRole('button', { name: 'Mark unread' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sample/mail/inbox')
    })
    expect(await screen.findByText('Marked unread.')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Folders' })
    expect(within(nav).getByRole('link', { name: /^Inbox/ })).toHaveTextContent('4 unread')
  })

  it('leaves select mode and clears the selection', async () => {
    open('/sample/mail/inbox')
    await screen.findByRole('listbox')
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getByText('Lunch on Friday'))
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    expect(screen.queryByText(/selected/)).toBeNull()
  })
})

describe('the signed-in tree', () => {
  it('sends a signed-out visitor from /mail to the sign-in page', async () => {
    const router = open('/mail/inbox')
    await screen.findByRole('heading', { level: 1, name: /Sign in/ })
    expect(router.state.location.pathname).toBe('/sign-in')
  })

  it('shows the inbox and links inside /mail to a signed-in visitor', async () => {
    session.token = 'token'
    const router = open('/mail/inbox')
    await screen.findByRole('listbox', { name: 'Inbox messages' })
    expect(router.state.location.pathname).toBe('/mail/inbox')
    fireEvent.click(
      within(await screen.findByRole('navigation', { name: 'Folders' })).getByRole('link', {
        name: 'Sent',
      }),
    )
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/mail/sent')
    })
    fireEvent.click(await screen.findByText('Re: Meeting notes'))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/mail/sent/t5%40example.test')
    })
  })
})

describe('the sign-out control', () => {
  it('shows a Sign out button on a mail page', async () => {
    open('/sample/mail/inbox')
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })
})
