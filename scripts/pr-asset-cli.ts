import { upload } from './pr-asset.ts'

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: pnpm run pr:asset <image>...')
  process.exit(1)
}
try {
  console.log(upload(files).join('\n'))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
