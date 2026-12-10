import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

export const ROOT = new URL('..', import.meta.url).pathname

export function walk(dir: string, skip: readonly string[] = []): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (skip.includes(entry)) continue
    if (statSync(full).isDirectory()) out.push(...walk(full, skip))
    else out.push(full)
  }
  return out
}

export function repoFiles(): string[] {
  return walk(ROOT, [
    'node_modules',
    '.git',
    'dist',
    '.output',
    'coverage',
    'playwright-report',
    'test-results',
    '.convex',
    'worktrees',
  ])
    .map((file) => relative(ROOT, file))
    .sort()
}

export function read(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8')
}
