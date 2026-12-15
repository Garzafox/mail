import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  compare,
  fileName,
  normalize,
  notCompared,
  readFiles,
  readLive,
  serialize,
  type Ruleset,
} from './rulesets-drift.ts'

const base = (): Ruleset => ({
  name: 'Require PR',
  enforcement: 'active',
  rules: [{ type: 'deletion' }],
  conditions: { ref_name: { include: ['refs/heads/main', '~DEFAULT_BRANCH'], exclude: [] } },
})

const live = (extra: Ruleset = {}): Ruleset => ({
  ...base(),
  id: 7,
  node_id: 'x',
  created_at: 'a',
  updated_at: 'b',
  _links: {},
  source: 'o/r',
  source_type: 'Repository',
  current_user_can_bypass: 'never',
  ...extra,
})

describe('normalize', () => {
  it('drops volatile fields', () => {
    expect(normalize(live())).toEqual(normalize(base()))
  })

  it('sorts keys and the known lists', () => {
    const a = normalize({
      name: 'n',
      bypass_actors: [{ actor_id: 2 }, { actor_id: 1 }],
      parameters: { required_status_checks: [{ context: 'b' }, { context: 'a' }] },
      conditions: { ref_name: { include: ['b', 'a'] } },
    })
    expect(JSON.stringify(a)).toBe(
      '{"bypass_actors":[{"actor_id":1},{"actor_id":2}],"conditions":{"ref_name":{"include":["a","b"]}},"name":"n","parameters":{"required_status_checks":[{"context":"a"},{"context":"b"}]}}',
    )
  })

  it('keeps the order of other lists', () => {
    const a = normalize({ rules: [{ type: 'b' }, { type: 'a' }] })
    expect(a).toEqual({ rules: [{ type: 'b' }, { type: 'a' }] })
  })
})

describe('fileName and serialize', () => {
  it('makes a slug', () => {
    expect(fileName('Protect release: branches!')).toBe('protect-release-branches.json')
  })

  it('ends with a newline and has no ids', () => {
    const text = serialize(live())
    expect(text.endsWith('}\n')).toBe(true)
    expect(text).not.toContain('node_id')
  })
})

describe('compare', () => {
  it('reports nothing for equal rulesets', () => {
    expect(compare({ 'a.json': base() }, [live()])).toEqual([])
  })

  it('reports a live ruleset with no file', () => {
    expect(compare({}, [live()])).toEqual([
      'Ruleset "Require PR" is live but has no file in .github/rulesets/.',
    ])
  })

  it('reports a file that is not live', () => {
    expect(compare({ 'a.json': base() }, [])).toEqual([
      'Ruleset "Require PR" has a file but is not live.',
    ])
  })

  it('reports a changed value', () => {
    const lines = compare({ 'a.json': base() }, [live({ enforcement: 'disabled' })])
    expect(lines).toEqual([
      'Ruleset "Require PR", enforcement: file has "active", live has "disabled".',
    ])
  })

  it('reports a missing path on either side', () => {
    const lines = compare({ 'a.json': base() }, [live({ extra: true })])
    expect(lines).toEqual(['Ruleset "Require PR", extra: file has (missing), live has true.'])
  })

  it('does not compare bypass_actors when the token cannot read them', () => {
    const file = { ...base(), bypass_actors: [] }
    expect(compare({ 'a.json': file }, [live()])).toEqual([])
    expect(notCompared([live()])).toEqual([
      'Ruleset "Require PR", bypass_actors: not compared, because the token cannot read it.',
    ])
  })

  it('reports a live bypass actor when the token can read them', () => {
    const file = { ...base(), bypass_actors: [] }
    const bypass = live({ bypass_actors: [{ actor_id: 5, actor_type: 'Integration' }] })
    expect(compare({ 'a.json': file }, [bypass])).toEqual([
      'Ruleset "Require PR", bypass_actors: file has [], live has (missing).',
      'Ruleset "Require PR", bypass_actors[0].actor_id: file has (missing), live has 5.',
      'Ruleset "Require PR", bypass_actors[0].actor_type: file has (missing), live has "Integration".',
    ])
    expect(notCompared([bypass])).toEqual([])
  })

  it('ignores the order of include lists', () => {
    const reordered = live({
      conditions: { ref_name: { include: ['~DEFAULT_BRANCH', 'refs/heads/main'], exclude: [] } },
    })
    expect(compare({ 'a.json': base() }, [reordered])).toEqual([])
  })

  it('catches a tag ruleset canary that loses a rule', () => {
    const file = { ...base(), rules: [{ type: 'deletion' }, { type: 'update' }] }
    expect(compare({ 'a.json': file }, [live()])).toEqual([
      'Ruleset "Require PR", rules[1].type: file has "update", live has (missing).',
    ])
  })
})

describe('readLive', () => {
  it('lists the rulesets and reads each one', () => {
    const calls: string[][] = []
    const gh = (args: string[]) => {
      calls.push(args)
      return args.includes('--paginate')
        ? JSON.stringify([[{ id: 7, name: 'x' }]])
        : JSON.stringify({ id: 7, name: 'x', rules: [] })
    }
    expect(readLive(gh)).toEqual([{ id: 7, name: 'x', rules: [] }])
    expect(calls[1]?.[1]).toBe('repos/{owner}/{repo}/rulesets/7')
  })
})

describe('readFiles', () => {
  it('reads only json files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rulesets-'))
    mkdirSync(join(dir, 'sub'))
    writeFileSync(join(dir, 'a.json'), JSON.stringify(base()))
    writeFileSync(join(dir, 'README.md'), 'x')
    expect(Object.keys(readFiles(dir))).toEqual(['a.json'])
  })
})
