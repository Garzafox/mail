import { describe, expect, it } from 'vitest'
import { checkedContentType, OCTET_STREAM } from './uploadType'

describe('checkedContentType', () => {
  it('keeps a stored type that matches the extension', () => {
    expect(checkedContentType('a.PDF', 'application/pdf')).toBe('application/pdf')
    expect(checkedContentType('a.jpeg', 'image/jpeg; charset=binary')).toBe('image/jpeg')
  })

  it('falls back when the stored type differs from the extension', () => {
    expect(checkedContentType('a.png', 'text/html')).toBe(OCTET_STREAM)
  })

  it('falls back for an unknown extension, no extension or no stored type', () => {
    expect(checkedContentType('a.xyz', 'text/html')).toBe(OCTET_STREAM)
    expect(checkedContentType('readme', 'text/plain')).toBe(OCTET_STREAM)
    expect(checkedContentType('a.pdf', undefined)).toBe(OCTET_STREAM)
    expect(checkedContentType('a.pdf', 'application/octet-stream')).toBe(OCTET_STREAM)
  })
})
