import { execFile } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { formatReport, parseConfig, type Resolver, runChecks } from './dns-check.ts'

const run = promisify(execFile)
const CONFIG_PATH = resolve(import.meta.dirname, 'dns-check.config.json')

const dig: Resolver = async (name, type) => {
  const { stdout } = await run('dig', ['+noall', '+answer', '+time=5', '+tries=2', type, name])
  return stdout
}

export async function main(): Promise<number> {
  const config = parseConfig(JSON.parse(readFileSync(CONFIG_PATH, 'utf8')))
  const report = formatReport(await runChecks(config, dig))
  console.log(report.lines.join('\n'))
  return report.ok ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = await main()
}
