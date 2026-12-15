import { existsSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { read, ROOT } from './helpers.ts'

type Step = { uses?: unknown; with?: unknown; run?: unknown }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const stepsOf = (job: unknown): Step[] =>
  isRecord(job) && Array.isArray(job['steps']) ? job['steps'].filter(isRecord) : []

const skipsInstall = (steps: Step[]) =>
  steps.some(
    (step) =>
      step.uses === './.github/actions/toolchain' &&
      isRecord(step.with) &&
      String(step.with['install']) === 'false',
  )

const IMPORT = /^(?:import|export)(\s+type)?\b[^;]*?\bfrom\s+['"]([^'"]+)['"]/gm

export function packageImports(entry: string, seen = new Set<string>()): string[] {
  if (seen.has(entry)) return []
  seen.add(entry)
  const found: string[] = []
  for (const match of read(entry).matchAll(IMPORT)) {
    const specifier = match[2] ?? ''
    if (match[1] || specifier.startsWith('node:')) continue
    if (specifier.startsWith('.')) {
      const next = relative(ROOT, join(ROOT, dirname(entry), specifier))
      if (existsSync(join(ROOT, next))) found.push(...packageImports(next, seen))
      else found.push(`${entry} -> ${specifier} (file not found)`)
    } else found.push(`${entry} -> ${specifier}`)
  }
  return found
}

const workflows = readdirSync(join(ROOT, '.github/workflows')).filter((f) => f.endsWith('.yml'))

const cases = workflows.flatMap((file) => {
  const doc: unknown = parse(read(`.github/workflows/${file}`))
  const jobs = isRecord(doc) && isRecord(doc['jobs']) ? Object.entries(doc['jobs']) : []
  return jobs
    .filter(([, job]) => skipsInstall(stepsOf(job)))
    .flatMap(([name, job]) =>
      stepsOf(job).flatMap((step) =>
        [
          ...(typeof step.run === 'string' ? step.run : '').matchAll(
            /\bnode\s+(scripts\/\S+\.ts)\b/g,
          ),
        ].map((m) => ({
          label: `${file} ${name}: ${m[1] ?? ''}`,
          script: m[1] ?? '',
        })),
      ),
    )
})

describe('a job that skips the dependency install', () => {
  it('runs at least one script', () => {
    expect(cases.length).toBeGreaterThan(0)
  })

  it.each(cases)('$label imports only node: modules and local files', ({ script }) => {
    expect(
      packageImports(script),
      'Remove install: false from the toolchain step, or import only node: modules.',
    ).toEqual([])
  })
})

describe('packageImports', () => {
  it('finds a package import in a script', () => {
    expect(packageImports('scripts/dns-check.ts')).toContain('scripts/dns-check.ts -> zod')
  })
})
