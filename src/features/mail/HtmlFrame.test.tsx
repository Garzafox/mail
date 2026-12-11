import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../global/session.ts', () => ({ getAuthToken: () => Promise.resolve(null) }))
vi.mock('@tanstack/react-start', () => ({ getGlobalStartContext: () => ({ nonce: undefined }) }))

const { createAppRouter } = await import('../../router.tsx')

describe('the message frame', () => {
  async function frame() {
    const router = createAppRouter({
      history: createMemoryHistory({ initialEntries: ['/sample/mail/inbox/t4%40example.test'] }),
    })
    render(<RouterProvider router={router} />)
    return screen.findByTitle('Message content')
  }

  it('is sandboxed with no scripts and no same origin', async () => {
    const iframe = await frame()
    const sandbox = iframe.getAttribute('sandbox') ?? ''
    expect(sandbox).toBe('allow-popups allow-popups-to-escape-sandbox')
    expect(sandbox).not.toMatch(/allow-scripts|allow-same-origin|allow-forms|allow-top-navigation/)
    expect(iframe).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(iframe).not.toHaveAttribute('src')
  })

  it('holds sanitized hostile mail under a strict frame CSP', async () => {
    const doc = (await frame()).getAttribute('srcdoc') ?? ''
    expect(doc).toContain('Your weekly digest')
    expect(doc).toContain('visit the shop')
    expect(doc).not.toMatch(
      /<script|onclick|javascript:|<iframe|<form|<input|refresh|evil\.example|track\.example/i,
    )
    expect(doc).toMatch(/Content-Security-Policy" content="default-src 'none'; img-src data:;/)
    expect(doc).toMatch(
      /<a href="https:\/\/shop\.example\.test\/offer" target="_blank" rel="noopener noreferrer">/,
    )
  })

  it('blocks remote images until the owner loads them for this message', async () => {
    const iframe = await frame()
    expect(screen.getByText(/1 remote image\. The app blocked them/)).toBeInTheDocument()
    expect(iframe.getAttribute('srcdoc')).not.toContain('track.example.test')
    fireEvent.click(screen.getByRole('button', { name: 'Load images' }))
    const loaded = screen.getByTitle('Message content').getAttribute('srcdoc') ?? ''
    expect(loaded).toContain('src="https://track.example.test/pixel.gif"')
    expect(loaded).toContain('img-src data: https:;')
    expect(screen.queryByRole('button', { name: 'Load images' })).toBeNull()
  })

  it('asks again for the next message', async () => {
    const router = createAppRouter({
      history: createMemoryHistory({ initialEntries: ['/sample/mail/inbox/t4%40example.test'] }),
    })
    render(<RouterProvider router={router} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Load images' }))
    await router.navigate({
      to: '/sample/mail/$folder/{-$threadId}',
      params: { folder: 'inbox', threadId: 't2@example.test' },
    })
    expect(await screen.findByRole('button', { name: 'Load images' })).toBeInTheDocument()
  })
})
