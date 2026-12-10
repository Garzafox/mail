import { useEffect, useState } from 'react'
import { clientEnv } from '../../global/env.ts'
import { CHECK_INTERVAL_MS, fetchLiveSha, isNewVersion, normalizeSha } from './version.ts'

export type UpdateToastProps = {
  own?: string | null
  fetchLive?: () => Promise<string | null>
  onReload?: () => void
}

function reloadPage(): void {
  window.location.reload()
}

export function UpdateToast({
  own = normalizeSha(clientEnv.gitSha),
  fetchLive = fetchLiveSha,
  onReload = reloadPage,
}: UpdateToastProps) {
  const [stale, setStale] = useState(false)

  useEffect(() => {
    if (own === null || stale) return
    let cancelled = false
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      const live = await fetchLive()
      if (!cancelled && isNewVersion(own, live)) setStale(true)
    }
    void check()
    const timer = setInterval(() => void check(), CHECK_INTERVAL_MS)
    const onVisible = () => void check()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [own, fetchLive, stale])

  if (!stale) return null

  return (
    <div role="status" className="update-toast">
      <p>A new version is available.</p>
      <button type="button" onClick={onReload}>
        Reload
      </button>
    </div>
  )
}
