import { readFile, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { securityHeaders, type Env } from './headers.ts'

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

export type HandlerOptions = { root: string; env: Env }

export function resolveFile(root: string, urlPath: string): string | null {
  const decoded = decodeURIComponent(urlPath.split('?')[0] ?? '/')
  const target = normalize(join(root, decoded))
  return target === root || target.startsWith(root + sep) ? target : null
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

export function createHandler({ root, env }: HandlerOptions) {
  const base = securityHeaders(env)
  const health = JSON.stringify({
    status: 'ok',
    sha: env['SOURCE_COMMIT'] ?? 'unknown',
    env: env['APP_ENV'] ?? 'unknown',
  })

  const serve = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const send = (status: number, type: string, body: string | Buffer, cache: string) => {
      response.writeHead(status, { ...base, 'Content-Type': type, 'Cache-Control': cache })
      response.end(body)
    }
    const url = request.url ?? '/'
    if (url === '/healthz') {
      send(200, TYPES['.json'] ?? 'application/json', health, 'no-store')
      return
    }
    const target = resolveFile(root, url)
    if (target === null) {
      send(400, 'text/plain; charset=utf-8', 'Bad request', 'no-store')
      return
    }
    const file = (await isFile(target)) ? target : join(root, 'index.html')
    const isAsset = file.includes(`${sep}assets${sep}`)
    const cache = isAsset ? 'public, max-age=31536000, immutable' : 'no-cache'
    const type = TYPES[extname(file)] ?? 'application/octet-stream'
    try {
      send(200, type, await readFile(file), cache)
    } catch {
      send(404, 'text/plain; charset=utf-8', 'Not found', 'no-store')
    }
  }

  return (request: IncomingMessage, response: ServerResponse): void => {
    serve(request, response).catch(() => {
      response.destroy()
    })
  }
}
