import { render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthTokenContext } from './authToken.ts'
import { MessageBodyView } from './MessageBody.tsx'

vi.mock('../../global/env.ts', () => ({ clientEnv: { convexSiteUrl: 'https://a.convex.site' } }))

const none = {
  text: undefined,
  html: undefined,
  messageId: 'm1',
  textInFile: false,
  htmlInFile: false,
} as const

function withToken(token: string | null) {
  return ({ children }: Readonly<{ children: ReactNode }>) => (
    <AuthTokenContext.Provider value={() => Promise.resolve(token)}>
      {children}
    </AuthTokenContext.Provider>
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MessageBodyView', () => {
  it('shows plain text as text, never as markup', () => {
    render(<MessageBodyView body={{ ...none, text: '<b>bold</b>\nline' }} />)
    expect(screen.getByText(/<b>bold<\/b>/)).toBeInTheDocument()
    expect(document.querySelector('b')).toBeNull()
  })

  it('says so when a message has no body', () => {
    render(<MessageBodyView body={none} />)
    expect(screen.getByText('This message has no text.')).toBeInTheDocument()
  })

  it('loads a large body from the authenticated route without cookies', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('large text body')))
    vi.stubGlobal('fetch', fetchFn)
    render(<MessageBodyView body={{ ...none, textInFile: true }} />, { wrapper: withToken('tok') })
    expect(screen.getByRole('status')).toHaveTextContent('Loading message')
    expect(await screen.findByText('large text body')).toBeInTheDocument()
    expect(fetchFn).toHaveBeenCalledWith(
      'https://a.convex.site/body?id=m1&part=text',
      expect.objectContaining({
        credentials: 'omit',
        headers: { authorization: 'Bearer tok' },
      }),
    )
  })

  it('shows an error when the stored body cannot load', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 500 })))
    render(<MessageBodyView body={{ ...none, textInFile: true }} />, { wrapper: withToken('tok') })
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('could not load this message')
    })
  })

  it('shows an error without a session token', async () => {
    const fetchFn = vi.fn()
    vi.stubGlobal('fetch', fetchFn)
    render(<MessageBodyView body={{ ...none, textInFile: true }} />, { wrapper: withToken(null) })
    expect(await screen.findByRole('alert')).toHaveTextContent('could not load this message')
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('puts a large HTML body in the sandboxed frame', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('<p>big html</p>')))
    render(<MessageBodyView body={{ ...none, htmlInFile: true }} />, { wrapper: withToken('tok') })
    const frame = await screen.findByTitle('Message content')
    expect(frame.getAttribute('srcdoc')).toContain('<p>big html</p>')
  })
})
