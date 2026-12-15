import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  compare,
  field,
  fileName,
  notCompared,
  readFiles,
  readLive,
  serialize,
} from './rulesets-drift.ts'

const dir = resolve(import.meta.dirname, '../.github/rulesets')

export function main(argv: string[]): number {
  const live = readLive()
  if (argv[0] === 'export') {
    mkdirSync(dir, { recursive: true })
    for (const ruleset of live) {
      writeFileSync(join(dir, fileName(field(ruleset, 'name'))), serialize(ruleset))
    }
    console.log(`Wrote ${live.length} ruleset files to .github/rulesets/.`)
    return 0
  }
  for (const note of notCompared(live)) console.log(note)
  const lines = compare(readFiles(dir), live)
  if (lines.length === 0) {
    console.log('The live rulesets match the files in .github/rulesets/.')
    return 0
  }
  console.error(
    ['The live rulesets differ from .github/rulesets/:', ...lines.map((l) => `- ${l}`)].join('\n'),
  )
  return 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2))
}
