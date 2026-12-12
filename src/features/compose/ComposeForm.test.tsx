import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ConvexError } from 'convex/values'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Id } from '../../../convex/_generated/dataModel'
import {
  ComposeForm,
  NO_RECIPIENT_TEXT,
  REMOVE_FAILED_TEXT,
  TOO_BIG_TEXT,
  WAIT_UPLOAD_TEXT,
} from './ComposeForm.tsx'
import {
  EMPTY_DRAFT,
  StorageIdSchema,
  type Draft,
  type SendHealth,
  type SendPayload,
} from './composeModel.ts'

afterEach(cleanup)

type Send = (payload: SendPayload) => Promise<void>
type Upload = (file: File) => Promise<Id<'_storage'>>

const STORAGE = StorageIdSchema.parse({ storageId: 'storage1' }).storageId

function setup(
  options: { initial?: Draft; onSend?: Send; onUpload?: Upload; health?: SendHealth } = {},
) {
  const onSend = vi.fn<Send>(options.onSend ?? (() => Promise.resolve()))
  const onUpload = vi.fn<Upload>(options.onUpload ?? (() => Promise.resolve(STORAGE)))
  render(
    <ComposeForm
      heading="New message"
      initial={options.initial ?? EMPTY_DRAFT}
      cancel={<a href="/">Cancel</a>}
      onSend={onSend}
      onUpload={onUpload}
      health={options.health}
    />,
  )
  return { onSend, onUpload }
}

function typeInto(label: string, text: string, key = 'Enter') {
  const input = screen.getByLabelText(label)
  fireEvent.change(input, { target: { value: text } })
  fireEvent.keyDown(input, { key })
}

function send() {
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
}

describe('ComposeForm recipients', () => {
  it('adds addresses on Enter, comma and blur, and shows each as a tag', () => {
    setup()
    typeInto('To', 'A@example.test b@example.test')
    typeInto('To', 'c@example.test', ',')
    const input = screen.getByLabelText('To')
    fireEvent.change(input, { target: { value: 'd@example.test' } })
    fireEvent.blur(input)
    const tags = screen.getByRole('grid', { name: 'To recipients' })
    expect(tags).toHaveTextContent('a@example.test')
    expect(tags).toHaveTextContent('d@example.test')
    expect(screen.getAllByRole('row')).toHaveLength(4)
  })

  it('keeps an invalid address in the input with an error', () => {
    setup()
    typeInto('To', 'good@example.test nope')
    expect(screen.getByLabelText('To')).toHaveValue('nope')
    expect(screen.getByLabelText('To')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Not a valid address: nope')).toBeVisible()
  })

  it('removes a tag with its button and the last tag with Backspace', () => {
    setup()
    typeInto('To', 'a@example.test b@example.test c@example.test')
    fireEvent.click(screen.getByRole('button', { name: 'Remove a@example.test' }))
    fireEvent.keyDown(screen.getByLabelText('To'), { key: 'Backspace' })
    expect(screen.getAllByRole('row')).toHaveLength(1)
    expect(screen.getByRole('grid')).toHaveTextContent('b@example.test')
  })

  it('shows Cc and Bcc on request, and at once for a reply all draft', () => {
    setup()
    expect(screen.queryByLabelText('Cc')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add Cc and Bcc' }))
    expect(screen.getByLabelText('Cc')).toBeVisible()
    cleanup()
    setup({ initial: { ...EMPTY_DRAFT, cc: ['c@example.test'] } })
    expect(screen.getByRole('grid', { name: 'Cc recipients' })).toHaveTextContent('c@example.test')
  })
})

describe('ComposeForm send', () => {
  it('refuses to send without a recipient', () => {
    const { onSend } = setup()
    send()
    expect(screen.getByRole('alert')).toHaveTextContent(NO_RECIPIENT_TEXT)
    expect(onSend).not.toHaveBeenCalled()
  })

  it('sends the draft with one send key and keeps the key for a retry', async () => {
    let fail = true
    const { onSend } = setup({
      initial: { ...EMPTY_DRAFT, to: ['a@example.test'], subject: 'Re: Plans' },
      onSend: () => {
        if (fail) {
          fail = false
          return Promise.reject(new ConvexError({ code: 'RATE_LIMIT' }))
        }
        return new Promise<void>(() => undefined)
      },
    })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Body' } })
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Re: Plans 2' } })
    send()
    expect(await screen.findByRole('alert')).toHaveTextContent('Wait one minute')
    send()
    expect(screen.getByRole('button', { name: 'Sending' })).toBeDisabled()
    const [first, second] = onSend.mock.calls.map(([payload]) => payload)
    expect(first).toMatchObject({
      to: ['a@example.test'],
      subject: 'Re: Plans 2',
      bodyText: 'Body',
      attachments: [],
    })
    expect(first?.sendKey).toBeTruthy()
    expect(second?.sendKey).toBe(first?.sendKey)
  })
})

describe('ComposeForm attachments', () => {
  function attach(...files: File[]) {
    fireEvent.change(screen.getByLabelText('Attach files'), { target: { files } })
  }

  it('uploads a file and sends its storage id', async () => {
    const { onSend, onUpload } = setup({ initial: { ...EMPTY_DRAFT, to: ['a@example.test'] } })
    attach(new File(['hello'], 'note.txt', { type: 'text/plain' }))
    expect(screen.getByText('Uploading')).toBeVisible()
    send()
    expect(screen.getByRole('alert')).toHaveTextContent(WAIT_UPLOAD_TEXT)
    await waitFor(() => {
      expect(screen.getByText('5 B')).toBeVisible()
    })
    expect(onUpload).toHaveBeenCalledOnce()
    send()
    expect(onSend.mock.calls[0]?.[0].attachments).toEqual([
      { storageId: STORAGE, fileName: 'note.txt' },
    ])
  })

  it('blocks the send while an upload failed, until the file is removed', async () => {
    setup({
      initial: { ...EMPTY_DRAFT, to: ['a@example.test'] },
      onUpload: () => Promise.reject(new Error('offline')),
    })
    attach(new File(['x'], 'bad.txt'))
    expect(await screen.findByText('Upload failed')).toBeVisible()
    send()
    expect(screen.getByRole('alert')).toHaveTextContent(REMOVE_FAILED_TEXT)
    fireEvent.click(screen.getByRole('button', { name: 'Remove bad.txt' }))
    expect(screen.queryByText('bad.txt')).toBeNull()
  })

  it('refuses files over 20 MB in total before any upload', async () => {
    const { onUpload } = setup()
    const big = new File([new Uint8Array(20 * 1024 * 1024 + 1)], 'big.bin')
    await act(() => {
      attach(big)
      return Promise.resolve()
    })
    expect(screen.getByRole('alert')).toHaveTextContent(TOO_BIG_TEXT)
    expect(onUpload).not.toHaveBeenCalled()
  })
})

describe('ComposeForm send health', () => {
  const health: SendHealth = { sendOn: true, sentToday: 12, sendsPerDay: 100 }

  it('shows nothing while the health loads', () => {
    setup()
    expect(screen.queryByText(/Sent \d+ of/)).toBeNull()
  })

  it('shows the daily quota', () => {
    setup({ health })
    expect(screen.getByRole('status')).toHaveTextContent('Sent 12 of 100 today')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows that the limit is reached', () => {
    setup({ health: { ...health, sentToday: 100 } })
    expect(screen.getByRole('status')).toHaveTextContent('The daily limit is reached.')
  })

  it('shows a notice when sending is off', () => {
    setup({ health: { ...health, sendOn: false } })
    expect(screen.getByRole('alert')).toHaveTextContent('Sending is off')
  })
})
