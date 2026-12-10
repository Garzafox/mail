import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  ALLOW_LIST_PATH,
  readAllowList,
  report,
  scanImports,
  sourceFiles,
  violations,
} from './boundary-scan.ts'
import { type AllowList, lowered } from './table-owner-scan.ts'

const ROOT = resolve(import.meta.dirname, '..')

const sorted = (list: AllowList): AllowList =>
  Object.fromEntries(
    Object.entries(list)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([file, row]) => [
        file,
        Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b))),
      ]),
  )

function main(args: string[]) {
  const files = sourceFiles()
  const found = violations(scanImports(files))
  if (args.includes('--update')) {
    const next = sorted(lowered(found, readAllowList()))
    writeFileSync(resolve(ROOT, ALLOW_LIST_PATH), `${JSON.stringify(next, null, 2)}\n`)
    console.log(`Lowered ${ALLOW_LIST_PATH}: ${Object.keys(next).length} files.`)
    return
  }
  const lines = report(found, readAllowList(), files)
  for (const line of lines) console.log(line)
  process.exitCode = lines.length > 0 ? 1 : 0
}

main(process.argv.slice(2))
