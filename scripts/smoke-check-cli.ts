import { realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { formatSmoke, nodeTlsConnector, parseTarget, runSmoke } from './smoke-check.ts'

const DEFAULT_MIN_CERT_DAYS = 14

export async function main(argv: readonly string[]): Promise<number> {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      env: { type: 'string' },
      web: { type: 'string' },
      site: { type: 'string' },
      'min-cert-days': { type: 'string', default: String(DEFAULT_MIN_CERT_DAYS) },
      'ingest-off': { type: 'boolean', default: false },
    },
  })
  const target = parseTarget({
    environment: values.env ?? '',
    webUrl: values.web ?? '',
    siteUrl: values.site ?? '',
    expectIngest: !values['ingest-off'],
    minCertDays: Number(values['min-cert-days']),
  })
  const report = formatSmoke(
    await runSmoke(target, (url, init) => fetch(url, init), nodeTlsConnector),
  )
  console.log(report.lines.join('\n'))
  return report.ok ? 0 : 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2))
}
