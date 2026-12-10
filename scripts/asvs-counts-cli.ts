import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { reportOf, rowsOf } from './asvs-counts.ts'

const ROOT = resolve(import.meta.dirname, '..')

for (const line of reportOf(rowsOf(readFileSync(resolve(ROOT, 'docs/asvs.md'), 'utf8'))))
  console.log(line)
