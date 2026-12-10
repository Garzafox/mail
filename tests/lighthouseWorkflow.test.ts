import { describe, expect, it } from 'vitest'
import { read } from './helpers.ts'

const ci = read('.github/workflows/ci.yml')
const job = ci.split(/^ {2}lighthouse:\s*$/m)[1]?.split(/^ {2}(?=[\w-]+:\s*$)/m)[0] ?? ''

describe('the Lighthouse job', () => {
  it('exists in ci.yml', () => {
    expect(job).not.toBe('')
  })

  it('runs on pull requests only', () => {
    expect(job).toMatch(/^\s+if: github\.event_name == 'pull_request'/m)
  })

  it('needs no other job, so it adds no time to the main path', () => {
    expect(job).not.toMatch(/^\s+needs:/m)
  })

  it('serves the built app on the port that the config reads', () => {
    const config = read('scripts/perf/lighthouserc.json')
    expect(config).toContain('http://localhost:3611/')
    expect(job).toContain('PORT=3611')
  })

  it('posts one sticky comment from a same-repository pull request only', () => {
    expect(job).toMatch(/head\.repo\.full_name == github\.repository/)
    expect(job).toMatch(/marocchino\/sticky-pull-request-comment@[0-9a-f]{40}/)
    expect(job).toMatch(/header: lighthouse/)
  })

  it('writes the comment with the narrowest token scope it needs', () => {
    expect(job).toMatch(/pull-requests: write/)
    expect(job).not.toMatch(/contents: write/)
  })

  it('never fails because of the report', () => {
    expect(job).toMatch(/name: Lighthouse report\n\s+if: always\(\)/)
  })
})
