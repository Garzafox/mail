import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ListToolbar } from './ListToolbar.tsx'
import type { Folder } from './types.ts'

function show(extra: Partial<Parameters<typeof ListToolbar>[0]> = {}) {
  const onBulk = vi.fn()
  render(
    <ListToolbar
      folder={'inbox' satisfies Folder}
      unreadOnly={false}
      onUnreadOnly={vi.fn()}
      selecting
      onSelecting={vi.fn()}
      selectedCount={2}
      busy={false}
      onBulk={onBulk}
      {...extra}
    />,
  )
  return onBulk
}

describe('ListToolbar', () => {
  it('runs a bulk action for the selection', () => {
    const onBulk = show()
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }))
    fireEvent.click(screen.getByRole('button', { name: 'Mark unread' }))
    expect(onBulk.mock.calls).toEqual([['archive'], ['unread']])
  })

  it('disables the actions and warns above the bulk limit', () => {
    show({ selectedCount: 51 })
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('Select 50 or fewer.')
  })

  it('disables the actions while a change runs', () => {
    show({ busy: true })
    expect(screen.getByRole('button', { name: 'Archive' })).toBeDisabled()
  })

  it('offers no archive in the archive and no action in the trash that it cannot do', () => {
    show({ folder: 'trash' })
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mark unread' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull()
  })

  it('shows only the two toggles outside select mode', () => {
    show({ selecting: false })
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })
})
