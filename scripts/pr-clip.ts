import { EvidenceError } from './evidence-error.ts'

export const CLIP_BYTES = 1024 * 1024

export type Clip = { video: string; out: string; from?: number; to?: number }

export const SIZES = [
  { width: 800, fps: 8 },
  { width: 640, fps: 6 },
  { width: 480, fps: 5 },
]

const USAGE = 'Usage: pnpm run pr:clip <video> <out.gif> [--from <seconds>] [--to <seconds>]'

function seconds(flag: string, value: string | undefined): number {
  const n = Number(value)
  if (value === undefined || !Number.isFinite(n) || n < 0)
    throw new EvidenceError(`${flag} needs a number of seconds.\n${USAGE}`)
  return n
}

function splitArgs(args: string[]): { paths: string[]; cut: { from?: number; to?: number } } {
  const paths: string[] = []
  const cut: { from?: number; to?: number } = {}
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === undefined) continue
    if (arg === '--from') cut.from = seconds(arg, args[++i])
    else if (arg === '--to') cut.to = seconds(arg, args[++i])
    else paths.push(arg)
  }
  return { paths, cut }
}

export function parseArgs(args: string[]): Clip {
  const { paths, cut } = splitArgs(args)
  const [video, out] = paths
  if (!video || !out || paths.length !== 2) throw new EvidenceError(USAGE)
  if (!out.toLowerCase().endsWith('.gif'))
    throw new EvidenceError(`The output must be a .gif file (got "${out}").`)
  if (cut.from !== undefined && cut.to !== undefined && cut.to <= cut.from)
    throw new EvidenceError('--to must be after --from.')
  return { video, out, ...cut }
}

export function ffmpegArgs(clip: Clip, size: { width: number; fps: number }): string[] {
  const cut = [
    ...(clip.from === undefined ? [] : ['-ss', String(clip.from)]),
    ...(clip.to === undefined ? [] : ['-to', String(clip.to)]),
  ]
  const palette =
    'split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle'
  const filter = `fps=${size.fps},mpdecimate,scale=${size.width}:-2:flags=lanczos,${palette}`
  return [
    '-v',
    'error',
    '-y',
    ...cut,
    '-i',
    clip.video,
    '-vf',
    filter,
    '-fps_mode',
    'vfr',
    '-loop',
    '0',
    clip.out,
  ]
}

export const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
