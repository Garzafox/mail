import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MessageBodyView } from './MessageBody.tsx'

const none = { text: undefined, html: undefined, textUrl: null, htmlUrl: null } as const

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

  it('loads a large body from storage without cookies', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('large text body')))
    vi.stubGlobal('fetch', fetchFn)
    render(<MessageBodyView body={{ ...none, textUrl: 'https://a.convex.cloud/f/1' }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading message')
    expect(await screen.findByText('large text body')).toBeInTheDocument()
    expect(fetchFn).toHaveBeenCalledWith(
      'https://a.convex.cloud/f/1',
      expect.objectContaining({ credentials: 'omit' }),
    )
  })

  it('shows an error when the stored body cannot load', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 500 })))
    render(<MessageBodyView body={{ ...none, textUrl: 'https://a.convex.cloud/f/2' }} />)
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('could not load this message')
    })
  })

  it('puts a large HTML body in the sandboxed frame', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('<p>big html</p>')))
    render(<MessageBodyView body={{ ...none, htmlUrl: 'https://a.convex.cloud/f/3' }} />)
    const frame = await screen.findByTitle('Message content')
    expect(frame.getAttribute('srcdoc')).toContain('<p>big html</p>')
  })
})
