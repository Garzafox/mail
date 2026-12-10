import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { EvidenceError } from './evidence-error.ts'
import { CLIP_BYTES, ffmpegArgs, megabytes, parseArgs, SIZES, type Clip } from './pr-clip.ts'

function render(clip: Clip): string {
  let bytes = 0
  for (const size of SIZES) {
    execFileSync('ffmpeg', ffmpegArgs(clip, size), { stdio: ['ignore', 'inherit', 'inherit'] })
    bytes = statSync(clip.out).size
    if (bytes <= CLIP_BYTES)
      return `${clip.out}: ${megabytes(bytes)}, ${size.width}px wide, ${size.fps} frames a second.`
  }
  throw new EvidenceError(
    `${clip.out} is ${megabytes(bytes)} at the smallest size, above the limit of ${megabytes(CLIP_BYTES)}. Cut the clip with --from and --to.`,
  )
}

try {
  console.log(render(parseArgs(process.argv.slice(2))))
} catch (error) {
  const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT'
  console.error(
    missing
      ? 'ffmpeg is not installed: brew install ffmpeg'
      : error instanceof Error
        ? error.message
        : error,
  )
  process.exit(1)
}
