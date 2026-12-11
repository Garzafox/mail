import { describe, expect, it } from 'vitest'
import {
  AUTH_MIDDLEWARE,
  AUTHED_LAYOUT,
  PUBLIC_ROUTES,
  PUBLIC_SERVER_FUNCTIONS,
  PUBLIC_SERVER_ROUTES,
} from '../src/global/publicRoutes.ts'
import { read, repoFiles } from './helpers.ts'

const SERVER_FN = /createServerFn\(/g
const SERVER_FN_DECLARATION = /(?:export\s+)?const\s+(\w+)\s*=\s*createServerFn\(/g
const FILE_ROUTE = /create(?:File|Root)Route(?:WithContext)?\(/
const FILE_ROUTE_PATH = /createFileRoute\('([^']+)'\)/g

type ServerFn = { file: string; name: string; guarded: boolean }

function statementAt(text: string, start: number): string {
  const end = text.indexOf('\nexport ', start + 1)
  return text.slice(start, end === -1 ? undefined : end)
}

export function scanServerFns(files: Record<string, string>) {
  const found: ServerFn[] = []
  const inline: string[] = []
  for (const [file, text] of Object.entries(files)) {
    const declared = [...text.matchAll(SERVER_FN_DECLARATION)]
    for (const match of declared) {
      const body = statementAt(text, match.index)
      found.push({
        file,
        name: match[1] ?? '',
        guarded: body.includes(`.middleware([${AUTH_MIDDLEWARE}`),
      })
    }
    if ([...text.matchAll(SERVER_FN)].length !== declared.length) inline.push(file)
  }
  return { found, inline }
}

export function unguardedServerFns(found: readonly ServerFn[], allowlist: readonly string[]) {
  return found.filter((fn) => !fn.guarded && !allowlist.includes(fn.name)).map((fn) => fn.name)
}

export function routePaths(files: Record<string, string>): string[] {
  return Object.values(files).flatMap((text) =>
    [...text.matchAll(FILE_ROUTE_PATH)].map((m) => m[1] ?? ''),
  )
}

export function unguardedRoutes(paths: readonly string[], allowlist: readonly string[]) {
  return paths.filter(
    (path) =>
      path !== AUTHED_LAYOUT && !path.startsWith(`${AUTHED_LAYOUT}/`) && !allowlist.includes(path),
  )
}

const isSource = (file: string) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)

const srcFiles = Object.fromEntries(
  repoFiles()
    .filter((f) => f.startsWith('src/') && isSource(f) && f !== 'src/routeTree.gen.ts')
    .map((f) => [f, read(f)]),
)
const routeFiles = Object.fromEntries(
  Object.entries(srcFiles).filter(([file]) => file.startsWith('src/routes/')),
)

describe('server function authorization coverage', () => {
  const { found, inline } = scanServerFns(srcFiles)

  it('finds the server functions', () => {
    expect(found.map((fn) => fn.name)).toContain('getAuthToken')
  })

  it('declares each server function as a named const', () => {
    expect(inline).toEqual([])
  })

  it('guards each server function with the auth middleware or lists it as public', () => {
    expect(unguardedServerFns(found, PUBLIC_SERVER_FUNCTIONS)).toEqual([])
  })

  it('lists only public server functions that exist', () => {
    const names = found.map((fn) => fn.name)
    expect(PUBLIC_SERVER_FUNCTIONS.filter((name) => !names.includes(name))).toEqual([])
  })

  it('detects an unguarded server function in a fixture', () => {
    const fixture = scanServerFns({
      'src/bad.ts': [
        "export const leak = createServerFn({ method: 'POST' }).handler(() => 1)",
        "export const safe = createServerFn({ method: 'POST' }).middleware([authMiddleware]).handler(() => 1)",
        "export const both = [createServerFn({ method: 'GET' })]",
      ].join('\n'),
    })
    expect(unguardedServerFns(fixture.found, [])).toEqual(['leak'])
    expect(fixture.inline).toEqual(['src/bad.ts'])
  })
})

describe('route authorization coverage', () => {
  const paths = routePaths(routeFiles)

  it('finds a route in each route file', () => {
    expect(Object.entries(routeFiles).filter(([, text]) => !FILE_ROUTE.test(text))).toEqual([])
  })

  it('puts each route under the _authed layout or lists it as public', () => {
    expect(paths).toContain('/_authed/')
    expect(unguardedRoutes(paths, PUBLIC_ROUTES)).toEqual([])
  })

  it('lists only public routes that exist', () => {
    expect(PUBLIC_ROUTES.filter((path) => !paths.includes(path))).toEqual([])
  })

  it('lists each Nitro server route as public', () => {
    const serverRoutes = repoFiles().filter((f) => f.startsWith('server/routes/') && isSource(f))
    expect(serverRoutes).toEqual([...PUBLIC_SERVER_ROUTES])
  })

  it('detects a route outside the layout in a fixture', () => {
    const fixture = routePaths({
      'src/routes/a.tsx': "createFileRoute('/inbox')({})",
      'src/routes/b.tsx': "createFileRoute('/_authed/inbox')({})",
      'src/routes/c.tsx': "createFileRoute('/_authedx')({})",
    })
    expect(unguardedRoutes(fixture, [])).toEqual(['/inbox', '/_authedx'])
  })
})
