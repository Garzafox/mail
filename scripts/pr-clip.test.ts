import { describe, expect, it } from 'vitest'
import { CLIP_BYTES, ffmpegArgs, parseArgs, SIZES } from './pr-clip.ts'

describe('parseArgs', () => {
  it('reads the video, the output and the cut', () => {
    expect(parseArgs(['in.webm', 'out.gif', '--from', '1.5', '--to', '4'])).toEqual({
      video: 'in.webm',
      out: 'out.gif',
      from: 1.5,
      to: 4,
    })
  })

  it('accepts the flags before the paths', () => {
    expect(parseArgs(['--to', '3', 'in.webm', 'OUT.GIF'])).toEqual({
      video: 'in.webm',
      out: 'OUT.GIF',
      to: 3,
    })
  })

  it('needs exactly two paths', () => {
    expect(() => parseArgs([])).toThrow('Usage:')
    expect(() => parseArgs(['in.webm'])).toThrow('Usage:')
    expect(() => parseArgs(['a', 'b.gif', 'c'])).toThrow('Usage:')
  })

  it('needs a .gif output', () => {
    expect(() => parseArgs(['in.webm', 'out.mp4'])).toThrow('must be a .gif file')
  })

  it('needs a number of seconds after a flag', () => {
    expect(() => parseArgs(['in.webm', 'out.gif', '--from'])).toThrow('--from needs a number')
    expect(() => parseArgs(['in.webm', 'out.gif', '--to', 'x'])).toThrow('--to needs a number')
    expect(() => parseArgs(['in.webm', 'out.gif', '--to', '-1'])).toThrow('--to needs a number')
  })

  it('needs --to after --from', () => {
    expect(() => parseArgs(['in.webm', 'out.gif', '--from', '5', '--to', '5'])).toThrow(
      '--to must be after --from.',
    )
  })
})

describe('ffmpegArgs', () => {
  const size = { width: 640, fps: 6 }

  it('omits the cut when no flag is set', () => {
    const args = ffmpegArgs({ video: 'in.webm', out: 'out.gif' }, size)
    expect(args).not.toContain('-ss')
    expect(args).not.toContain('-to')
    expect(args.slice(-1)).toEqual(['out.gif'])
  })

  it('puts the cut before the input', () => {
    const args = ffmpegArgs({ video: 'in.webm', out: 'out.gif', from: 2, to: 6 }, size)
    expect(args.slice(args.indexOf('-ss'), args.indexOf('-i'))).toEqual(['-ss', '2', '-to', '6'])
  })

  it('sets the width and the frame rate in the filter', () => {
    const args = ffmpegArgs({ video: 'in.webm', out: 'out.gif' }, size)
    expect(args[args.indexOf('-vf') + 1]).toContain('fps=6,mpdecimate,scale=640:-2')
  })
})

describe('sizes', () => {
  it('shrinks from one step to the next', () => {
    const widths = SIZES.map((s) => s.width)
    expect(widths).toEqual([...widths].sort((a, b) => b - a))
    expect(CLIP_BYTES).toBe(1024 * 1024)
  })
})
