import { realpathSync } from 'node:fs'
import { text } from 'node:stream/consumers'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { checkConvexConfig, parseEnvironment, parseNames } from './convex-config-check.ts'

export async function main(argv: readonly string[]): Promise<number> {
  const { values } = parseArgs({ args: [...argv], options: { env: { type: 'string' } } })
  const environment = parseEnvironment(values.env ?? '')
  const report = checkConvexConfig(environment, parseNames(await text(process.stdin)))
  console.log(report.lines.join('\n'))
  return report.ok ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2))
}
