import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export type Json = null | boolean | number | string | Json[] | JsonObject
export interface JsonObject extends Record<string, Json> {
  readonly name?: Json
}
export type Ruleset = Record<string, Json>

export const field = (ruleset: Ruleset, key: string) => {
  const value = ruleset[key]
  return typeof value === 'string' ? value : JSON.stringify(value)
}

const DROPPED = [
  'id',
  'node_id',
  'created_at',
  'updated_at',
  'current_user_can_bypass',
  '_links',
  'source',
  'source_type',
]
const SORTED_LISTS: Record<string, string> = {
  include: '',
  exclude: '',
  required_status_checks: 'context',
  bypass_actors: 'actor_id',
}

const isObject = (value: Json): value is Record<string, Json> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function canonical(value: Json, key = ''): Json {
  if (Array.isArray(value)) {
    const items = value.map((item) => canonical(item))
    const by = SORTED_LISTS[key]
    if (by === undefined) return items
    const sortKey = (item: Json) => {
      const picked = isObject(item) ? item[by] : item
      return typeof picked === 'string' ? picked : JSON.stringify(picked)
    }
    return items.sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
  }
  if (isObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v, k)]),
    )
  }
  return value
}

export function normalize(ruleset: Ruleset): Ruleset {
  const kept = Object.fromEntries(Object.entries(ruleset).filter(([key]) => !DROPPED.includes(key)))
  const result = canonical(kept)
  return isObject(result) ? result : {}
}

export const fileName = (name: string) =>
  `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}.json`

export const serialize = (ruleset: Ruleset) => `${JSON.stringify(normalize(ruleset), null, 2)}\n`

function flatten(value: Json, path: string, out: Map<string, string>) {
  if (Array.isArray(value) && value.length > 0)
    for (const [i, item] of value.entries()) flatten(item, `${path}[${i}]`, out)
  else if (isObject(value) && Object.keys(value).length > 0)
    for (const [k, v] of Object.entries(value)) flatten(v, path ? `${path}.${k}` : k, out)
  else out.set(path, JSON.stringify(value))
}

const UNREADABLE = ['bypass_actors']

const hiddenKeys = (liveRuleset: Ruleset) => UNREADABLE.filter((key) => !(key in liveRuleset))

export const notCompared = (live: Ruleset[]): string[] =>
  live.flatMap((ruleset) =>
    hiddenKeys(ruleset).map(
      (key) =>
        `Ruleset "${field(ruleset, 'name')}", ${key}: not compared, because the token cannot read it.`,
    ),
  )

export function compare(files: Record<string, Ruleset>, live: Ruleset[]): string[] {
  const lines: string[] = []
  const liveByName = new Map(live.map((ruleset) => [field(ruleset, 'name'), normalize(ruleset)]))
  const fileByName = new Map(
    Object.values(files).map((ruleset) => [field(ruleset, 'name'), normalize(ruleset)]),
  )
  for (const name of [...liveByName.keys()].sort()) {
    if (!fileByName.has(name))
      lines.push(`Ruleset "${name}" is live but has no file in .github/rulesets/.`)
  }
  for (const name of [...fileByName.keys()].sort()) {
    const liveRuleset = liveByName.get(name)
    if (!liveRuleset) {
      lines.push(`Ruleset "${name}" has a file but is not live.`)
      continue
    }
    const a = new Map<string, string>()
    const b = new Map<string, string>()
    const hidden = hiddenKeys(liveRuleset)
    const fileRuleset = Object.entries(fileByName.get(name) ?? {}).filter(
      ([key]) => !hidden.includes(key),
    )
    flatten(Object.fromEntries(fileRuleset), '', a)
    flatten(liveRuleset, '', b)
    for (const path of [...new Set([...a.keys(), ...b.keys()])].sort()) {
      if (a.get(path) !== b.get(path))
        lines.push(
          `Ruleset "${name}", ${path}: file has ${a.get(path) ?? '(missing)'}, live has ${b.get(path) ?? '(missing)'}.`,
        )
    }
  }
  return lines
}

type Gh = (args: string[]) => string
const defaultGh: Gh = (args) => execFileSync('gh', args, { encoding: 'utf8' })

const parseRuleset = (text: string): Ruleset => {
  const value: unknown = JSON.parse(text)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('A ruleset must be a JSON object.')
  }
  return Object.fromEntries(Object.entries(value))
}

const parseRulesets = (text: string): Ruleset[] => {
  const value: unknown = JSON.parse(text)
  if (!Array.isArray(value)) throw new Error('The ruleset list must be a JSON array.')
  return value.flat().map((item) => parseRuleset(JSON.stringify(item)))
}

export function readLive(gh: Gh = defaultGh): Ruleset[] {
  const list = parseRulesets(gh(['api', '--paginate', '--slurp', 'repos/{owner}/{repo}/rulesets']))
  return list.map((item) =>
    parseRuleset(gh(['api', `repos/{owner}/{repo}/rulesets/${field(item, 'id')}`])),
  )
}

export function readFiles(dir: string): Record<string, Ruleset> {
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => [f, parseRuleset(readFileSync(join(dir, f), 'utf8'))]),
  )
}
