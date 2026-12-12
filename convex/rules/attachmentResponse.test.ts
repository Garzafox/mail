import { describe, expect, it } from 'vitest'
import {
  bodyHeaders,
  contentDisposition,
  downloadHeaders,
  originAllowed,
  preflightHeaders,
  safeFileName,
} from './attachmentResponse'

describe('safeFileName', () => {
  it('replaces quotes, slashes and control characters', () => {
    expect(safeFileName('a"b/c\\d\r\n.txt')).toBe('a_b_c_d__.txt')
  })
  it('falls back for an empty or dot name', () => {
    expect(safeFileName('')).toBe('attachment')
    expect(safeFileName('..')).toBe('attachment')
  })
  it('limits the length', () => {
    expect(safeFileName('x'.repeat(400))).toHaveLength(255)
  })
})

describe('contentDisposition', () => {
  it('is an attachment with an ASCII name and a UTF-8 name', () => {
    expect(contentDisposition('café 100%.pdf')).toBe(
      'attachment; filename="caf_ 100_.pdf"; filename*=UTF-8\'\'caf%C3%A9%20100%25.pdf',
    )
  })
})

describe('contentDisposition with quote marks', () => {
  it('encodes the characters that encodeURIComponent leaves alone', () => {
    expect(contentDisposition("a(1)*'.txt")).toContain("filename*=UTF-8''a%281%29%2A%27.txt")
  })
})

describe('bodyHeaders', () => {
  it('sends a body as private plain text that no browser can render', () => {
    const headers = bodyHeaders('https://a.example.test')
    expect(headers['content-type']).toBe('text/plain; charset=utf-8')
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['content-security-policy']).toBe("default-src 'none'; sandbox")
    expect(headers['cache-control']).toBe('private, no-store')
    expect(headers['access-control-allow-origin']).toBe('https://a.example.test')
  })
})

describe('downloadHeaders and originAllowed', () => {
  it('never lets the browser sniff or render the file', () => {
    const headers = downloadHeaders('x.svg', 'https://a.example.test')
    expect(headers['content-type']).toBe('application/octet-stream')
    expect(headers['x-content-type-options']).toBe('nosniff')
  })
  it('allows only the exact origin', () => {
    expect(originAllowed('https://a.example.test', 'https://a.example.test')).toBe(true)
    expect(originAllowed('https://a.example.test.evil', 'https://a.example.test')).toBe(false)
    expect(originAllowed(null, 'https://a.example.test')).toBe(false)
  })
})

describe('preflightHeaders', () => {
  it('allows GET with the authorization header for one origin', () => {
    expect(preflightHeaders('https://a.example.test')).toMatchObject({
      'access-control-allow-origin': 'https://a.example.test',
      'access-control-allow-methods': 'GET',
      'access-control-allow-headers': 'authorization',
    })
  })
})
