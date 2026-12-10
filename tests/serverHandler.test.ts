import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { createServer, request, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createHandler, resolveFile } from '../server/handler.ts'

let server: Server
let base = ''

beforeAll(async () => {
  const root = await mkdtemp(join(tmpdir(), 'dist-'))
  await mkdir(join(root, 'assets'))
  await writeFile(join(root, 'index.html'), '<h1>home</h1>')
  await writeFile(join(root, 'assets', 'app.js'), 'export {}')
  await writeFile(join(root, 'data.bin'), 'x')
  server = createServer(createHandler({ root, env: { SOURCE_COMMIT: 'abc', APP_ENV: 'test' } }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('No port')
  base = `http://127.0.0.1:${String(address.port)}`
})

afterAll(async () => {
  await new Promise<void>((done) => {
    server.close(() => {
      done()
    })
  })
})

function rawStatus(path: string): Promise<number> {
  const { port } = new URL(base)
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: Number(port), path }, (response) => {
      response.resume()
      resolve(response.statusCode ?? 0)
    })
    req.on('error', reject)
    req.end()
  })
}

describe('server handler', () => {
  it('reports health with the commit', async () => {
    const response = await fetch(`${base}/healthz`)
    expect(await response.json()).toEqual({ status: 'ok', sha: 'abc', env: 'test' })
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('serves the app with security headers', async () => {
    const response = await fetch(`${base}/`)
    expect(await response.text()).toContain('home')
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('falls back to the app for an unknown route', async () => {
    expect(await (await fetch(`${base}/some/route`)).text()).toContain('home')
  })

  it('caches assets for a year', async () => {
    const response = await fetch(`${base}/assets/app.js`)
    expect(response.headers.get('cache-control')).toContain('immutable')
    expect(response.headers.get('content-type')).toContain('javascript')
  })

  it('serves an unknown type as binary', async () => {
    expect((await fetch(`${base}/data.bin`)).headers.get('content-type')).toBe(
      'application/octet-stream',
    )
  })
})

describe('server handler errors', () => {
  it('answers 400 for a path outside the root', async () => {
    expect(await rawStatus('/../../etc/passwd')).toBe(400)
  })

  it('answers 404 when there is no index file', async () => {
    const empty = await mkdtemp(join(tmpdir(), 'empty-'))
    const other = createServer(createHandler({ root: empty, env: {} }))
    await new Promise<void>((done) => {
      other.listen(0, done)
    })
    const address = other.address()
    if (address === null || typeof address === 'string') throw new Error('No port')
    const response = await fetch(`http://127.0.0.1:${String(address.port)}/`)
    expect(response.status).toBe(404)
    await new Promise<void>((done) => {
      other.close(() => {
        done()
      })
    })
  })

  it('closes the connection on a malformed URL', async () => {
    await expect(fetch(`${base}/%E0%A4%A`)).rejects.toThrow()
  })
})

describe('resolveFile', () => {
  it('refuses a path outside the root', () => {
    expect(resolveFile('/srv/dist', '/../secret')).toBeNull()
    expect(resolveFile('/srv/dist', '/%2e%2e/secret')).toBeNull()
    expect(resolveFile('/srv/dist', '/a.js?x=1')).toBe('/srv/dist/a.js')
  })
})
