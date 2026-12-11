import { describe, expect, it } from 'vitest'
import { SCRUBBED, scrub, withWideEvent } from './wideEvent'

function collect() {
  const lines: string[] = []
  return { lines, sink: (line: string) => lines.push(line) }
}

function parse(line: string | undefined): unknown {
  const value: unknown = JSON.parse(line ?? '{}')
  return value
}

const plain: unknown = 'plain'

describe('scrub', () => {
  it('hides sensitive keys and email values', () => {
    expect(
      scrub({
        userEmail: 'a@b.example.test',
        note: 'write to a@b.example.test',
        ok: 1,
        list: [{ token: 'x' }],
      }),
    ).toEqual({
      userEmail: SCRUBBED,
      note: SCRUBBED,
      ok: 1,
      list: [{ token: SCRUBBED }],
    })
  })
})

describe('withWideEvent', () => {
  it('emits one event on success', async () => {
    const { lines, sink } = collect()
    let tick = 0
    const result = await withWideEvent(
      { kind: 'query', name: 'x:y', sink, now: () => (tick += 5) },
      (event) => {
        event.add({ count: 2, email: 'a@b.example.test' })
        return Promise.resolve('done')
      },
    )
    expect(result).toBe('done')
    expect(lines).toHaveLength(1)
    const event = parse(lines[0])
    expect(event).toMatchObject({ wide_event: 1, outcome: 'success', duration_ms: 5 })
    expect(event).toMatchObject({ fields: { count: 2, email: SCRUBBED } })
  })

  it('emits one event with the error and rethrows', async () => {
    const { lines, sink } = collect()
    await expect(
      withWideEvent({ kind: 'mutation', name: 'x:z', sink }, () =>
        Promise.reject(new Error('boom')),
      ),
    ).rejects.toThrow('boom')
    expect(lines).toHaveLength(1)
    expect(parse(lines[0])).toMatchObject({ error: { type: 'Error', message: 'boom' } })
  })

  it('describes a thrown value that is not an Error', async () => {
    const { lines, sink } = collect()
    await expect(
      withWideEvent({ kind: 'job', name: 'x:j', sink }, () => Promise.reject(plain)),
    ).rejects.toBe('plain')
    expect(parse(lines[0])).toMatchObject({ error: { type: 'unknown' } })
  })

  it('writes to the console by default', async () => {
    const lines: unknown[] = []
    const original = console.log
    console.log = (line: unknown) => lines.push(line)
    try {
      await withWideEvent({ kind: 'http', name: 'x:h' }, () => Promise.resolve(1))
    } finally {
      console.log = original
    }
    expect(lines).toHaveLength(1)
  })
})
