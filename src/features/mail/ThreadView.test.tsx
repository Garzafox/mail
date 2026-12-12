import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Id } from '../../../convex/_generated/dataModel'
import { z } from '../../global/zod.ts'
import { ThreadView } from './ThreadView.tsx'
import type { MessageView, ThreadState } from './types.ts'

const docId = (value: string) => z.pipe(z.string(), z.custom<Id<'messages'>>()).parse(value)

const base: MessageView = {
  key: 'm1',
  direction: 'inbound',
  folder: 'inbox',
  from: 'a@example.test',
  fromName: undefined,
  to: ['owner@example.test'],
  cc: [],
  subject: 'Hello',
  sortAt: 1,
  isRead: true,
  body: { text: 'Hi', html: undefined, messageId: 'm1', textInFile: false, htmlInFile: false },
  attachments: [],
}

function show(messages: readonly MessageView[]) {
  const state: ThreadState = { status: 'ready', subject: 'Hello', unreadCount: 0, messages }
  const root = createRootRoute({
    component: () => (
      <ThreadView
        folder="inbox"
        state={state}
        zone="UTC"
        onDownload={vi.fn()}
        onCommand={vi.fn()}
      />
    ),
  })
  const compose = createRoute({ getParentRoute: () => root, path: '/compose' })
  const router = createRouter({
    routeTree: root.addChildren([compose]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(<RouterProvider router={router} />)
}

describe('ThreadView delivery banner', () => {
  const out: MessageView = { ...base, key: 'o', direction: 'outbound', folder: 'sent' }

  it('shows an alert with the reason code for a bounced send', async () => {
    show([{ ...out, deliveryStatus: 'bounced', deliveryError: 'mailbox_full' }])
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This message was not delivered (Bounced).')
    expect(alert).toHaveTextContent('Reason code: mailbox_full.')
  })

  it('shows an alert for a failed send without a code', async () => {
    show([{ ...out, deliveryStatus: 'failed' }])
    expect(await screen.findByRole('alert')).toHaveTextContent('Not sent')
  })

  it('shows no alert for a delivered, unknown or received message', async () => {
    show([
      { ...out, key: 'd', deliveryStatus: 'delivered' },
      { ...out, key: 'n' },
      { ...base, key: 'r', deliveryStatus: 'bounced' },
    ])
    await screen.findByRole('heading', { level: 2, name: 'Hello' })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('ThreadView reply links', () => {
  it('links Reply and Reply all to the last received message', async () => {
    show([
      { ...base, key: 'a', replyId: docId('doc_a') },
      { ...base, key: 'b', direction: 'outbound', replyId: docId('doc_b') },
    ])
    const reply = await screen.findByRole('link', { name: 'Reply' })
    expect(reply).toHaveAttribute('href', '/compose?reply=doc_a&mode=reply')
    expect(screen.getByRole('link', { name: 'Reply all' })).toHaveAttribute(
      'href',
      '/compose?reply=doc_a&mode=replyAll',
    )
  })

  it('shows no link without a received message with an id', async () => {
    show([{ ...base }, { ...base, key: 'b', direction: 'outbound' }])
    await screen.findByRole('heading', { level: 2, name: 'Hello' })
    expect(screen.queryByRole('link', { name: 'Reply' })).toBeNull()
  })
})
