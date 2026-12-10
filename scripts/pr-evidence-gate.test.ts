import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  evidenceGate,
  fromBodyFile,
  parsePullRequestApi,
  isBackendPath,
  isUiPath,
  showsDiagram,
  showsImage,
  waiverReason,
} from './pr-evidence-gate.ts'

const pr = (files: string[], body = '', author = 'dev') => ({ author, files, body })
const MERMAID = '```mermaid\nflowchart LR\n  A --> B\n```'
const IMAGE = '![after](https://github.com/user-attachments/assets/abc-123)'

describe('paths', () => {
  it('classifies UI and backend files', () => {
    expect(isUiPath('src/routes/index.tsx')).toBe(true)
    expect(isUiPath('src/styles.css')).toBe(true)
    expect(isUiPath('README.md')).toBe(false)
    expect(isBackendPath('convex/hello.ts')).toBe(true)
    expect(isBackendPath('convex/hello.test.ts')).toBe(false)
    expect(isBackendPath('convex/_generated/api.d.ts')).toBe(false)
  })
})

describe('evidence detection', () => {
  it('finds images and diagrams outside comments and code', () => {
    expect(showsImage(IMAGE)).toBe(true)
    expect(showsImage(`<!-- ${IMAGE} -->`)).toBe(false)
    expect(showsImage('`' + IMAGE + '`')).toBe(false)
    expect(showsDiagram(MERMAID)).toBe(true)
    expect(showsDiagram('```js\nx\n```')).toBe(false)
  })

  it('reads a waiver reason', () => {
    expect(waiverReason('no-visual-change: copy only', 'no-visual-change')).toBe('copy only')
    expect(waiverReason('nothing', 'no-visual-change')).toBeNull()
  })
})

describe('evidenceGate', () => {
  it('passes when no UI or backend file changed', () => {
    expect(evidenceGate(pr(['README.md'])).pass).toBe(true)
  })

  it('passes for a bot', () => {
    expect(evidenceGate(pr(['src/a.tsx'], '', 'dependabot[bot]')).pass).toBe(true)
  })

  it('fails a UI change with no image', () => {
    const out = evidenceGate(pr(['src/a.tsx']))
    expect(out.pass).toBe(false)
    expect(out.message).toContain('no-visual-change')
  })

  it('passes a UI change with an image or a waiver', () => {
    expect(evidenceGate(pr(['src/a.tsx'], IMAGE)).pass).toBe(true)
    expect(evidenceGate(pr(['src/a.tsx'], 'no-visual-change: refactor')).pass).toBe(true)
  })

  it('needs a diagram or a waiver for a backend change', () => {
    expect(evidenceGate(pr(['convex/a.ts'])).pass).toBe(false)
    expect(evidenceGate(pr(['convex/a.ts'], MERMAID)).pass).toBe(true)
    expect(evidenceGate(pr(['convex/a.ts'], 'no-flow-change: rename')).pass).toBe(true)
  })

  it('fails when one of two rules fails', () => {
    expect(evidenceGate(pr(['src/a.tsx', 'convex/a.ts'], MERMAID)).pass).toBe(false)
  })
})

describe('fromBodyFile', () => {
  it('reads a body file and file list', () => {
    const file = join(tmpdir(), 'pr-body.md')
    writeFileSync(file, 'body text')
    expect(fromBodyFile(['--body', file, 'a.ts'])).toEqual({
      author: 'local',
      body: 'body text',
      files: ['a.ts'],
    })
  })

  it('rejects bad usage', () => {
    expect(() => fromBodyFile(['nope'])).toThrow('Usage')
  })
})

describe('parsePullRequestApi', () => {
  it('reads the body and the login', () => {
    expect(parsePullRequestApi({ body: 'b', user: { login: 'dev' } })).toEqual({
      body: 'b',
      user: { login: 'dev' },
    })
  })

  it('tolerates missing fields', () => {
    expect(parsePullRequestApi({})).toEqual({ body: null, user: { login: 'unknown' } })
  })

  it('rejects a non-object', () => {
    expect(() => parsePullRequestApi(3)).toThrow('Unexpected')
  })
})
