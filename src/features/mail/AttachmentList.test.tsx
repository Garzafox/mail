import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AttachmentList } from './AttachmentList.tsx'
import type { AttachmentView } from './types.ts'

const file = (id: string, status: AttachmentView['status']): AttachmentView => ({
  id,
  fileName: `${id}.pdf`,
  contentType: 'application/pdf',
  size: 10,
  status,
})

describe('AttachmentList', () => {
  it('renders nothing without attachments', () => {
    const { container } = render(<AttachmentList attachments={[]} onDownload={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('offers a download only for a stored file', () => {
    render(
      <AttachmentList
        attachments={[file('a', 'stored'), file('b', 'pending'), file('c', 'failed')]}
        onDownload={vi.fn()}
      />,
    )
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByText('Saving')).toBeInTheDocument()
    expect(screen.getByText('Not available')).toBeInTheDocument()
  })

  it('shows an error when the download fails and clears it on the next try', async () => {
    const onDownload = vi
      .fn()
      .mockRejectedValueOnce(new Error('REFUSED'))
      .mockResolvedValue(undefined)
    render(<AttachmentList attachments={[file('a', 'stored')]} onDownload={onDownload} />)
    const button = screen.getByRole('button', { name: 'Download a.pdf' })
    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('download failed')
    fireEvent.click(button)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
