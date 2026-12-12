import { describe, expect, it, vi } from 'vitest'
import { isGuarded } from './lib/functions'
import { PUBLIC_FUNCTIONS, PUBLIC_HTTP_ROUTES } from './lib/publicAllowlist'

type Found = { id: string; isPublic: boolean; guarded: boolean }

const KINDS = ['isQuery', 'isMutation', 'isAction'] as const

function flag(value: unknown, key: string): boolean {
  return (
    (typeof value === 'function' || typeof value === 'object') &&
    value !== null &&
    key in value &&
    Object.getOwnPropertyDescriptor(value, key)?.value === true
  )
}

const isRegistered = (value: unknown) => KINDS.some((kind) => flag(value, kind))

export function convexFunctions(modules: Record<string, Record<string, unknown>>): Found[] {
  return Object.entries(modules).flatMap(([file, exports]) => {
    const module = file.replace(/^\.\//, '').replace(/\.ts$/, '')
    return Object.entries(exports)
      .filter(([, value]) => isRegistered(value))
      .map(([name, value]) => ({
        id: `${module}:${name}`,
        isPublic: flag(value, 'isPublic'),
        guarded: isGuarded(value),
      }))
  })
}

export function unguarded(found: readonly Found[], allowlist: readonly string[]): string[] {
  return found
    .filter((fn) => fn.isPublic && !fn.guarded && !allowlist.includes(fn.id))
    .map((fn) => fn.id)
}

async function loadModules() {
  vi.stubEnv('BETTER_AUTH_SECRET', crypto.randomUUID() + crypto.randomUUID())
  const loaders = import.meta.glob<Record<string, unknown>>([
    './**/*.ts',
    '!./**/*.test.ts',
    '!./_generated/**',
    '!./convex.config.ts',
    '!./auth.config.ts',
  ])
  const entries = await Promise.all(
    Object.entries(loaders).map(async ([file, load]) => [file, await load()] as const),
  )
  vi.unstubAllEnvs()
  return Object.fromEntries(entries)
}

const GUARDED_HTTP_ROUTES: readonly string[] = ['/attachment', '/body']

describe('Convex authorization coverage', () => {
  it('guards every public function that is not in the allowlist', async () => {
    const found = convexFunctions(await loadModules())
    expect(found.map((fn) => fn.id)).toContain('hello:whoami')
    expect(unguarded(found, PUBLIC_FUNCTIONS)).toEqual([])
  })

  it('lists only functions that exist and are public', async () => {
    const found = convexFunctions(await loadModules())
    const publicIds = found.filter((fn) => fn.isPublic && !fn.guarded).map((fn) => fn.id)
    expect([...PUBLIC_FUNCTIONS].sort()).toEqual(publicIds.sort())
  })

  it('serves only the allowed HTTP routes', async () => {
    const { default: http } = await import('./http')
    const routes = http.getRoutes()
    expect(routes.length).toBeGreaterThan(0)
    expect(
      routes
        .map(([path]) => path)
        .filter(
          (path) => !PUBLIC_HTTP_ROUTES.includes(path) && !GUARDED_HTTP_ROUTES.includes(path),
        ),
    ).toEqual([])
  })

  it('detects an unguarded public function in a fixture', () => {
    const fixture = [
      { id: 'bad:leak', isPublic: true, guarded: false },
      { id: 'bad:internal', isPublic: false, guarded: false },
      { id: 'good:read', isPublic: true, guarded: true },
    ]
    expect(unguarded(fixture, [])).toEqual(['bad:leak'])
    expect(unguarded(fixture, ['bad:leak'])).toEqual([])
  })
})
