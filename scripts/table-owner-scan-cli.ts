import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  ALLOW_LIST_PATH,
  type AllowList,
  lowered,
  nonOwnerWrites,
  readAllowList,
  report,
  scanDbWrites,
  unresolvedWrites,
} from './table-owner-scan.ts'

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

const total = (list: AllowList): number =>
  Object.values(list).reduce((sum, row) => sum + Object.values(row).reduce((a, b) => a + b, 0), 0)

function writeAllowList(list: AllowList, verb: string): void {
  writeFileSync(resolve(ROOT, ALLOW_LIST_PATH), `${JSON.stringify(sorted(list), null, 2)}\n`)
  console.log(
    `${verb} ${ALLOW_LIST_PATH}: ${Object.keys(list).length} files, ${total(list)} writes.`,
  )
}

function main(args: string[]) {
  const writes = scanDbWrites()
  const unresolved = unresolvedWrites(writes)
  const found = nonOwnerWrites(writes)
  if (args.includes('--init')) {
    writeAllowList(found, 'Wrote')
    return
  }
  if (args.includes('--update')) {
    writeAllowList(lowered(found, readAllowList()), 'Lowered')
    return
  }
  const lines = [
    ...unresolved.map((u) => `${u}: the table is not known. Pass a typed id.`),
    ...report(found, readAllowList()),
  ]
  for (const line of lines) console.log(line)
  process.exitCode = lines.length > 0 ? 1 : 0
}

main(process.argv.slice(2))
