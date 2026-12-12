import { execFile } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const SAFE_PATH = '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin'
const NEW_SHA = '83bdff4d1d87dcd2d45f1bff98206f5e7956192e'
const OLD_SHA = 'fc249d0fe8e4a3d38cc8d646258cec9c63fa1cf5'
const NEW_IMAGE = `ghcr.io/garzafox/mail@sha256:${'a'.repeat(64)}`
const OLD_IMAGE = `ghcr.io/garzafox/mail@sha256:${'b'.repeat(64)}`
const API_KEY = 'test-dokploy-key-not-real'

type Result = { code: number; out: string }

function run(script: string, env: Record<string, string>, cwd = root): Promise<Result> {
  return new Promise((done) => {
    execFile(
      'bash',
      [join(root, script)],
      { cwd, env: { PATH: SAFE_PATH, ...env } },
      (error, stdout, stderr) => {
        done({ code: error ? Number(error.code ?? 1) : 0, out: stdout + stderr })
      },
    )
  })
}

let server: Server | undefined
const temps: string[] = []
afterEach(() => {
  server?.close()
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'deploy-test-'))
  temps.push(dir)
  return dir
}

type Host = { calls: string[]; images: string[]; keys: string[] }

function host(
  serves: (image: string) => string,
  failCall?: string,
): Promise<{ url: string; seen: Host }> {
  const seen: Host = { calls: [], images: [], keys: [] }
  let current = ''
  const local = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk: Buffer) => (body += chunk.toString()))
    req.on('end', () => {
      const path = req.url ?? ''
      if (path.startsWith('/api/')) {
        const call = path.slice(5)
        seen.calls.push(call)
        seen.keys.push(String(req.headers['x-api-key']))
        if (call === failCall) {
          res.writeHead(500).end()
          return
        }
        const parsed: unknown = JSON.parse(body)
        if (call === 'application.update' && typeof parsed === 'object' && parsed !== null) {
          const image = 'dockerImage' in parsed ? String(parsed.dockerImage) : ''
          seen.images.push(image)
          current = image
        }
        res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}')
        return
      }
      if (path === '/healthz') {
        res
          .writeHead(200, { 'Content-Type': 'application/json' })
          .end(JSON.stringify({ status: 'ok', sha: serves(current), env: 'production' }))
        return
      }
      res.writeHead(200, { 'Content-Security-Policy': "default-src 'self'" }).end('ok')
    })
  })
  server = local
  return new Promise((done) =>
    local.listen(0, '127.0.0.1', () => {
      const address = local.address()
      const port = typeof address === 'object' && address ? address.port : 0
      done({ url: `http://127.0.0.1:${port}`, seen })
    }),
  )
}

function release(url: string, env: Record<string, string> = {}): Promise<Result> {
  return run('.github/scripts/release.sh', {
    DEPLOY_ENV: 'production',
    HEALTH_BASE_URL: url,
    DOKPLOY_API_URL: `${url}/api`,
    DOKPLOY_API_KEY: API_KEY,
    DOKPLOY_APP_ID: 'app-test',
    NEW_SHA,
    NEW_IMAGE,
    PREVIOUS_SHA: OLD_SHA,
    PREVIOUS_IMAGE: OLD_IMAGE,
    TIMEOUT_SECONDS: '2',
    INTERVAL_SECONDS: '1',
    ...env,
  })
}

const servesImage = (image: string) => (image === NEW_IMAGE ? NEW_SHA : OLD_SHA)

describe('release.sh', () => {
  it('deploys the image by digest and passes when the host serves the new commit', async () => {
    const { url, seen } = await host(servesImage)
    const { code, out } = await release(url)
    expect(code, out).toBe(0)
    expect(seen.calls).toEqual(['application.update', 'application.deploy'])
    expect(seen.images).toEqual([NEW_IMAGE])
    expect(seen.keys.every((key) => key === API_KEY)).toBe(true)
    expect(out).not.toContain(API_KEY)
  })

  it('fails the health gate, deploys the previous image again and stays red', async () => {
    const { url, seen } = await host(() => OLD_SHA)
    const { code, out } = await release(url)
    expect(code).not.toBe(0)
    expect(out).toContain('Failure mode: stale')
    expect(out).toContain('Rolled back')
    expect(seen.images).toEqual([NEW_IMAGE, OLD_IMAGE])
    expect(out).not.toContain(API_KEY)
  })

  it('says so when the rollback does not serve the previous commit either', async () => {
    const { url } = await host(() => 'c'.repeat(40))
    const { code, out } = await release(url)
    expect(code).not.toBe(0)
    expect(out).toContain('Rollback failed')
  })

  it('fails without a rollback when no previous release is known', async () => {
    const { url, seen } = await host(() => OLD_SHA)
    const { code, out } = await release(url, { PREVIOUS_SHA: '', PREVIOUS_IMAGE: '' })
    expect(code).not.toBe(0)
    expect(out).toContain('No previous release is known')
    expect(seen.images).toEqual([NEW_IMAGE])
  })

  it('refuses an image tag and calls nothing', async () => {
    const { url, seen } = await host(servesImage)
    const { code, out } = await release(url, { NEW_IMAGE: 'ghcr.io/garzafox/mail:latest' })
    expect(code).not.toBe(0)
    expect(out).toContain('Nothing was deployed')
    expect(seen.calls).toEqual([])
  })

  it('names the Dokploy call that failed and rolls back', async () => {
    const { url } = await host(servesImage, 'application.deploy')
    const { code, out } = await release(url)
    expect(code).not.toBe(0)
    expect(out).toContain('application.deploy failed')
  })
})

function repoWith(file: string | undefined): string {
  const dir = tempDir()
  mkdirSync(join(dir, 'secrets'))
  if (file !== undefined) writeFileSync(join(dir, 'secrets', file), 'ciphertext')
  return dir
}

function fakeSops(json: Record<string, string> | 'fail'): string {
  const bin = tempDir()
  const script =
    json === 'fail' ? '#!/bin/sh\nexit 1\n' : `#!/bin/sh\nprintf '%s' '${JSON.stringify(json)}'\n`
  writeFileSync(join(bin, 'sops'), script)
  chmodSync(join(bin, 'sops'), 0o755)
  return bin
}

const REAL = {
  CONVEX_DEPLOY_KEY: 'prod:test-key',
  DOKPLOY_API_KEY: 'test-key',
  DOKPLOY_APP_ID: 'app-test',
}

function preflight(
  cwd: string,
  sops: string,
  env: Record<string, string> = {},
): Promise<Result & { output: string }> {
  const output = join(tempDir(), 'output')
  writeFileSync(output, '')
  return run(
    '.github/scripts/deploy-preflight.sh',
    {
      PATH: `${sops}:${SAFE_PATH}`,
      DEPLOY_ENV: 'production',
      SOPS_AGE_KEY: 'AGE-SECRET-KEY-TEST',
      VITE_CONVEX_URL: 'https://example.test',
      VITE_CONVEX_SITE_URL: 'https://example.test',
      GITHUB_OUTPUT: output,
      ...env,
    },
    cwd,
  ).then((result) => ({ ...result, output: readFileSync(output, 'utf8') }))
}

describe('deploy-preflight.sh', () => {
  it('is ready when the key, the file, the URL and every real value are there', async () => {
    const result = await preflight(repoWith('prod.ci.enc.yaml'), fakeSops(REAL))
    expect(result.code, result.out).toBe(0)
    expect(result.output).toContain('ready=true')
    expect(result.output).toContain('secrets-file=secrets/prod.ci.enc.yaml')
    expect(result.out).not.toContain('test-key')
  })

  it('fails red when the environment has no SOPS_AGE_KEY', async () => {
    const result = await preflight(repoWith('prod.ci.enc.yaml'), fakeSops(REAL), {
      SOPS_AGE_KEY: '',
    })
    expect(result.code).toBe(1)
    expect(result.output).toBe('ready=false\n')
    expect(result.out).toContain('::error')
    expect(result.out).toContain('no SOPS_AGE_KEY secret')
  })

  it('fails red when the staging secrets file does not exist', async () => {
    const result = await preflight(repoWith(undefined), fakeSops(REAL), { DEPLOY_ENV: 'staging' })
    expect(result.code).toBe(1)
    expect(result.output).toBe('ready=false\n')
    expect(result.out).toContain('secrets/staging.ci.enc.yaml does not exist')
  })

  it('fails red when the environment has no VITE_CONVEX_URL', async () => {
    const result = await preflight(repoWith('prod.ci.enc.yaml'), fakeSops(REAL), {
      VITE_CONVEX_URL: '',
    })
    expect(result.code).toBe(1)
    expect(result.output).toBe('ready=false\n')
    expect(result.out).toContain('::error')
  })

  it('fails red when the environment has no VITE_CONVEX_SITE_URL', async () => {
    const result = await preflight(repoWith('prod.ci.enc.yaml'), fakeSops(REAL), {
      VITE_CONVEX_SITE_URL: '',
    })
    expect(result.code).toBe(1)
    expect(result.output).toBe('ready=false\n')
    expect(result.out).toContain('no VITE_CONVEX_SITE_URL variable')
  })

  it('fails red and names each placeholder value, never a value', async () => {
    const sops = fakeSops({ ...REAL, DOKPLOY_API_KEY: 'PLACEHOLDER', DOKPLOY_APP_ID: '' })
    const result = await preflight(repoWith('prod.ci.enc.yaml'), sops)
    expect(result.code).toBe(1)
    expect(result.output).toBe('ready=false\n')
    expect(result.out).toContain('no real value for: DOKPLOY_API_KEY DOKPLOY_APP_ID')
    expect(result.out).not.toContain('prod:test-key')
  })

  it('fails red when the key cannot decrypt the file', async () => {
    const result = await preflight(repoWith('prod.ci.enc.yaml'), fakeSops('fail'))
    expect(result.code).not.toBe(0)
    expect(result.out).toContain('cannot decrypt')
  })

  it('fails red on an unknown environment', async () => {
    const result = await preflight(repoWith('prod.ci.enc.yaml'), fakeSops(REAL), {
      DEPLOY_ENV: 'prod',
    })
    expect(result.code).not.toBe(0)
  })
})
