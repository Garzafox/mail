import { describe, expect, it } from 'vitest'
import { read } from './helpers.ts'

const ci = read('.github/workflows/ci.yml')
const job = ci.split(/^ {2}e2e-flow:\s*$/m)[1]?.split(/^ {2}(?=[\w-]+:\s*$)/m)[0] ?? ''

describe('the E2E mail flow job', () => {
  it('exists in ci.yml', () => {
    expect(job).not.toBe('')
  })

  it('has a job time limit and a step time limit', () => {
    expect(job).toMatch(/^\s{4}timeout-minutes: \d+$/m)
    expect(job).toMatch(
      /^\s{8}timeout-minutes: \d+\n\s+env:\n\s+CI: 'true'\n\s+run: pnpm run e2e:flow$/m,
    )
  })

  it('keeps the step limit below the job limit', () => {
    const limits = [...job.matchAll(/timeout-minutes: (\d+)/g)].map((match) => Number(match[1]))
    expect(limits).toHaveLength(2)
    expect(Math.max(...limits)).toBe(limits[0])
    expect(Math.min(...limits)).toBeLessThan(limits[0] ?? 0)
  })

  it('caches the Convex backend and the browser with the lock file in the key', () => {
    expect(job).toContain('path: ~/.cache/convex/binaries')
    expect(job).toContain('path: ~/.cache/ms-playwright')
    expect(job.match(/hashFiles\('pnpm-lock\.yaml'\)/g)).toHaveLength(2)
  })

  it('pins each action to a commit', () => {
    const uses = [...job.matchAll(/uses: (\S+)/g)].map((match) => match[1] ?? '')
    for (const action of uses.filter((name) => !name.startsWith('./'))) {
      expect(action).toMatch(/@[0-9a-f]{40}$/)
    }
  })

  it('is watched by the main-red job', () => {
    expect(ci).toMatch(/needs: \[[^\]]*\be2e-flow\b[^\]]*\]/)
  })

  it('uploads its logs only on failure', () => {
    expect(job).toMatch(/if: failure\(\)/)
    expect(job).toContain('.e2e-flow/')
  })
})
