import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UpdateToast } from './UpdateToast.tsx'
import { CHECK_INTERVAL_MS } from './version.ts'

const OURS = '83bdff4d1d87dcd2d45f1bff98206f5e7956192e'
const LIVE = 'fc249d0fe8e4a3d38cc8d646258cec9c63fa1cf5'

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('UpdateToast', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    setVisibility('visible')
  })

  it('stays hidden while the server runs this bundle', async () => {
    const fetchLive = vi.fn(() => Promise.resolve(OURS))
    render(<UpdateToast own={OURS} fetchLive={fetchLive} />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(fetchLive).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows the toast when an interval check finds another commit', async () => {
    let live = OURS
    render(<UpdateToast own={OURS} fetchLive={() => Promise.resolve(live)} />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    live = LIVE
    await act(() => vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS))
    expect(screen.getByRole('status')).toHaveTextContent('A new version is available.')
  })

  it('reloads when the user presses Reload', async () => {
    const onReload = vi.fn()
    render(<UpdateToast own={OURS} fetchLive={() => Promise.resolve(LIVE)} onReload={onReload} />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(onReload).toHaveBeenCalledOnce()
  })

  it('does not check a hidden tab, and checks again when the tab shows', async () => {
    const fetchLive = vi.fn(() => Promise.resolve(LIVE))
    setVisibility('hidden')
    render(<UpdateToast own={OURS} fetchLive={fetchLive} />)
    await act(() => vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS))
    expect(fetchLive).not.toHaveBeenCalled()
    await act(() => {
      setVisibility('visible')
      return vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('never checks without a build id, so local dev stays quiet', async () => {
    const fetchLive = vi.fn(() => Promise.resolve(LIVE))
    render(<UpdateToast own={null} fetchLive={fetchLive} />)
    await act(() => vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 2))
    expect(fetchLive).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('stops checking once the toast shows', async () => {
    const fetchLive = vi.fn(() => Promise.resolve(LIVE))
    render(<UpdateToast own={OURS} fetchLive={fetchLive} />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    await act(() => vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 3))
    expect(fetchLive).toHaveBeenCalledTimes(1)
  })

  it('uses the commit of the client env by default', async () => {
    const fetchLive = vi.fn(() => Promise.resolve(LIVE))
    render(<UpdateToast fetchLive={fetchLive} />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(fetchLive).not.toHaveBeenCalled()
  })
})
