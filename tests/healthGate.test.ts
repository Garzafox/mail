import { execFile } from 'node:child_process'
import { type Server, createServer } from 'node:http'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const SAFE_PATH = '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin'
const SHA = '83bdff4d1d87dcd2d45f1bff98206f5e7956192e'
const OLD = 'fc249d0fe8e4a3d38cc8d646258cec9c63fa1cf5'
const CSP = "default-src 'self'"

let server: Server | undefined
afterEach(() => {
  server?.close()
})

type Route = { status: number; body?: unknown; headers?: Record<string, string> }

function serve(routes: Record<string, Route>): Promise<string> {
  const local = createServer((req, res) => {
    const route = routes[req.url ?? ''] ?? { status: 404 }
    res.writeHead(route.status, { 'Content-Type': 'application/json', ...route.headers })
    res.end(route.body === undefined ? '' : JSON.stringify(route.body))
  })
  server = local
  return new Promise((done) =>
    local.listen(0, '127.0.0.1', () => {
      const address = local.address()
      done(`http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`)
    }),
  )
}

function gate(
  baseUrl: string,
  env: Record<string, string> = {},
): Promise<{ code: number; out: string }> {
  return new Promise((done) => {
    execFile(
      'bash',
      ['.github/scripts/health-gate.sh'],
      {
        cwd: root,
        env: {
          PATH: SAFE_PATH,
          HEALTH_BASE_URL: baseUrl,
          EXPECTED_SHA: SHA,
          EXPECTED_ENV: 'staging',
          TIMEOUT_SECONDS: '2',
          INTERVAL_SECONDS: '1',
          ...env,
        },
      },
      (error, stdout, stderr) => {
        done({ code: error ? Number(error.code ?? 1) : 0, out: stdout + stderr })
      },
    )
  })
}

const health = (sha: string, env = 'staging'): Route => ({
  status: 200,
  body: { ok: true, sha, env },
})
const page: Route = { status: 200, headers: { 'Content-Security-Policy': CSP } }

describe('health-gate.sh', () => {
  it('passes when /healthz reports the pushed commit and the smoke page answers 200', async () => {
    const url = await serve({ '/healthz': health(SHA), '/sign-in': page })
    const { code, out } = await gate(url)
    expect(code, out).toBe(0)
    expect(out).toContain('Health gate passed.')
  })

  it('passes when the root redirects to the sign-in page, which answers 200', async () => {
    const url = await serve({
      '/healthz': health(SHA),
      '/': { status: 307, headers: { Location: '/sign-in' } },
      '/sign-in': page,
    })
    const { code, out } = await gate(url)
    expect(code, out).toBe(0)
  })

  it('goes red and names a stale build when the old commit keeps serving', async () => {
    const url = await serve({ '/healthz': health(OLD), '/sign-in': page })
    const { code, out } = await gate(url)
    expect(code).not.toBe(0)
    expect(out).toContain('Failure mode: stale')
    expect(out).toContain(OLD)
  })

  it('goes red at once when the host serves the wrong environment', async () => {
    const url = await serve({ '/healthz': health(SHA, 'prod'), '/sign-in': page })
    const { code, out } = await gate(url, { TIMEOUT_SECONDS: '30' })
    expect(code).not.toBe(0)
    expect(out).toContain('Failure mode: wrong-env')
  })

  it('names the HTTP status when /healthz answers 404', async () => {
    const url = await serve({ '/sign-in': page })
    const { code, out } = await gate(url)
    expect(code).not.toBe(0)
    expect(out).toContain('Failure mode: http-404')
  })

  it('goes red when the host is not reachable', async () => {
    const { code, out } = await gate('http://127.0.0.1:1')
    expect(code).not.toBe(0)
    expect(out).toContain('Failure mode: unreachable')
  })

  it('goes red and names the page when a smoke page is not 200', async () => {
    const url = await serve({
      '/healthz': health(SHA),
      '/sign-in': page,
      '/about': { status: 500 },
    })
    const { code, out } = await gate(url, { SMOKE_PATHS: '/sign-in /about' })
    expect(code).not.toBe(0)
    expect(out).toContain('/about answered 500')
  })

  it('goes red when the first smoke page sends no CSP, or a report-only CSP', async () => {
    const headerSets: Record<string, string>[] = [
      { 'Content-Security-Policy-Report-Only': CSP },
      {},
    ]
    for (const headers of headerSets) {
      const url = await serve({ '/healthz': health(SHA), '/sign-in': { status: 200, headers } })
      const { code, out } = await gate(url)
      expect(code).not.toBe(0)
      expect(out).toContain('CSP not enforced')
      server?.close()
    }
  })
})
