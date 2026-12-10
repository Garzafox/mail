import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

export const REPORT_DIR = '.lighthouseci'
export const REPORT_FILE = 'report.md'
export const CONFIG_FILE = 'scripts/perf/lighthouserc.json'

export type Limits = {
  minScore: number
  maxLcpMs: number
  maxCls: number
  maxBytes: number
}

export type Run = {
  url: string
  score: number
  lcpMs: number
  cls: number
  bytes: number
}

type ManifestEntry = { url: string; isRepresentativeRun: boolean; jsonPath: string }

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) throw new Error('LIGHTHOUSE_NOT_AN_OBJECT')
  return Object.fromEntries(Object.entries(value))
}

function child(record: Record<string, unknown>, key: string): Record<string, unknown> {
  return asRecord(record[key])
}

function numberAt(record: Record<string, unknown>, key: string): number {
  const value = record[key]
  if (typeof value !== 'number') throw new Error('LIGHTHOUSE_NOT_A_NUMBER')
  return value
}

export function limitsFrom(config: unknown): Limits {
  const assertions = child(child(child(asRecord(config), 'ci'), 'assert'), 'assertions')
  const options = (name: string, key: string): number => {
    const entry = assertions[name]
    if (!Array.isArray(entry)) throw new Error('LIGHTHOUSE_ASSERTION_MISSING')
    return numberAt(asRecord(entry[1]), key)
  }
  return {
    minScore: options('categories:performance', 'minScore'),
    maxLcpMs: options('largest-contentful-paint', 'maxNumericValue'),
    maxCls: options('cumulative-layout-shift', 'maxNumericValue'),
    maxBytes: options('total-byte-weight', 'maxNumericValue'),
  }
}

export function parseManifest(raw: unknown): ManifestEntry[] {
  if (!Array.isArray(raw)) throw new Error('manifest.json must be an array')
  return raw.map((item) => {
    const entry = asRecord(item)
    const { url, jsonPath, isRepresentativeRun } = entry
    if (typeof url !== 'string' || typeof jsonPath !== 'string')
      throw new Error('manifest entry needs url and jsonPath')
    return { url, jsonPath, isRepresentativeRun: isRepresentativeRun === true }
  })
}

export function parseRun(url: string, raw: unknown): Run {
  const lhr = asRecord(raw)
  const score = numberAt(child(child(lhr, 'categories'), 'performance'), 'score')
  const audits = child(lhr, 'audits')
  const audit = (id: string) => numberAt(asRecord(audits[id]), 'numericValue')
  return {
    url,
    score,
    lcpMs: audit('largest-contentful-paint'),
    cls: audit('cumulative-layout-shift'),
    bytes: audit('total-byte-weight'),
  }
}

function mark(pass: boolean): string {
  return pass ? 'pass' : '**fail**'
}

function pagePath(url: string): string {
  try {
    return new URL(url).pathname
  } catch {
    return url
  }
}

export function renderTable(run: Run, limits: Limits): string {
  const rows = [
    [
      'Performance score',
      run.score.toFixed(2),
      `at least ${limits.minScore}`,
      run.score >= limits.minScore,
    ],
    [
      'LCP',
      `${Math.round(run.lcpMs)} ms`,
      `at most ${limits.maxLcpMs} ms`,
      run.lcpMs <= limits.maxLcpMs,
    ],
    ['CLS', run.cls.toFixed(3), `at most ${limits.maxCls}`, run.cls <= limits.maxCls],
    [
      'Total bytes',
      `${Math.round(run.bytes)}`,
      `at most ${limits.maxBytes}`,
      run.bytes <= limits.maxBytes,
    ],
  ] as const
  return [
    `#### \`${pagePath(run.url)}\``,
    '',
    '| Measure | Median run | Limit | Result |',
    '|---|---|---|---|',
    ...rows.map(
      ([name, value, limit, pass]) => `| ${name} | ${value} | ${limit} | ${mark(pass)} |`,
    ),
  ].join('\n')
}

export function passes(run: Run, limits: Limits): boolean {
  return (
    run.score >= limits.minScore &&
    run.lcpMs <= limits.maxLcpMs &&
    run.cls <= limits.maxCls &&
    run.bytes <= limits.maxBytes
  )
}

export function renderReport(
  runs: Run[],
  limits: Limits,
  links: { run?: string; artifact?: string },
): string {
  const allPass = runs.every((run) => passes(run, limits))
  const lines = [
    '### Lighthouse',
    '',
    `${allPass ? 'All limits pass.' : '**At least one limit fails.**'} Mobile preset, median of 3 runs. Limits: \`scripts/perf/lighthouserc.json\`.`,
    '',
    ...runs.flatMap((run) => [renderTable(run, limits), '']),
  ]
  if (links.run)
    lines.push(
      `[Workflow run](${links.run})${links.artifact ? ` | [Artifact \`lighthouse-reports\`](${links.artifact})` : ''}`,
    )
  return `${lines.join('\n').trimEnd()}\n`
}

export function build(
  dir: string,
  limits: Limits,
  links: { run?: string; artifact?: string },
): string | null {
  const manifestPath = join(dir, 'manifest.json')
  if (!existsSync(manifestPath)) return null
  const entries = parseManifest(JSON.parse(readFileSync(manifestPath, 'utf8'))).filter(
    (entry) => entry.isRepresentativeRun,
  )
  if (entries.length === 0) return null
  const runs = entries.map((entry) =>
    parseRun(entry.url, JSON.parse(readFileSync(join(dir, basename(entry.jsonPath)), 'utf8'))),
  )
  return renderReport(runs, limits, links)
}
