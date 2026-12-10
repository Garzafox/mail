import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build, CONFIG_FILE, limitsFrom, REPORT_DIR, REPORT_FILE } from './lighthouse-report.ts'

try {
  const config: unknown = JSON.parse(readFileSync(CONFIG_FILE, 'utf8'))
  const run = process.argv[2]
  const links = run ? { run, artifact: `${run}#artifacts` } : {}
  const report = build(REPORT_DIR, limitsFrom(config), links)
  if (report === null) {
    console.log('No Lighthouse results found: no report written.')
  } else {
    writeFileSync(join(REPORT_DIR, REPORT_FILE), report)
    console.log(report)
  }
} catch {
  console.error('LIGHTHOUSE_REPORT_FAILED: no report written.')
}
