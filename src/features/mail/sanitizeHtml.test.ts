import { describe, expect, it } from 'vitest'
import { FRAME_CSS, FRAME_CSS_HASH } from '../../global/mailFrame.ts'
import { frameCsp, frameDocument, sanitizeHtml } from './sanitizeHtml.ts'

const clean = (input: string, load = false) => sanitizeHtml(input, load).html

describe('sanitizeHtml: active content', () => {
  it('removes script, event handlers and javascript links', () => {
    const html = clean(
      '<p onclick="x()">a</p><script>alert(1)</script><a href="javascript:alert(1)">b</a><img src="x" onerror="alert(1)">',
    )
    expect(html).not.toMatch(/script|onclick|onerror|javascript:/i)
    expect(html).toContain('<p>a</p>')
  })

  it('removes meta refresh, base, link, style and form elements', () => {
    const html = clean(
      '<meta http-equiv="refresh" content="0;url=https://evil.example.test"><base href="https://evil.example.test/"><link rel="stylesheet" href="https://evil.example.test/a.css"><style>p{color:red}</style><form action="https://evil.example.test"><input name="a"><button>go</button></form><p>text</p>',
    )
    expect(html).not.toMatch(/meta|refresh|<base|<link|<style|<form|<input|<button/i)
    expect(html).toContain('text')
  })

  it('removes iframe, object, embed, svg and math', () => {
    const html = clean(
      '<iframe src="https://evil.example.test"></iframe><object data="x"></object><embed src="x"><svg><script>1</script></svg><math><mi>x</mi></math><p>ok</p>',
    )
    expect(html).not.toMatch(/iframe|object|embed|svg|math/i)
    expect(html).toContain('<p>ok</p>')
  })

  it('removes style attributes, data attributes and srcset', () => {
    const html = clean(
      '<p style="background:url(https://evil.example.test/a)" data-x="1">a</p><img src="https://evil.example.test/a.png" srcset="https://evil.example.test/b.png 2x">',
    )
    expect(html).not.toMatch(/style=|data-x|srcset/i)
  })

  it('survives a mutation XSS probe', () => {
    const html = clean('<noscript><p title="</noscript><img src=x onerror=alert(1)>">')
    expect(html).not.toMatch(/onerror/i)
  })
})

describe('sanitizeHtml: links', () => {
  it('opens each link in a new tab with noopener noreferrer', () => {
    const html = clean('<a href="https://a.example.test/x" target="_self" rel="opener">a</a>')
    expect(html).toContain('href="https://a.example.test/x"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).not.toContain('opener"')
  })

  it('keeps mailto and tel and drops relative, fragment and data links', () => {
    expect(clean('<a href="mailto:a@example.test">m</a>')).toContain('href="mailto:a@example.test"')
    expect(clean('<a href="tel:+10000000">t</a>')).toContain('href="tel:+10000000"')
    for (const href of ['/inbox', '#top', 'data:text/html,x', 'vbscript:x', ' javascript:x']) {
      expect(clean(`<a href="${href}">x</a>`)).not.toContain('href=')
    }
  })
})

describe('sanitizeHtml: remote images', () => {
  const tag = '<p><img src="https://track.example.test/p.gif" width="1" height="1"></p>'

  it('blocks a remote image by default and counts it', () => {
    const result = sanitizeHtml(tag, false)
    expect(result.blockedImages).toBe(1)
    expect(result.html).not.toContain('track.example.test')
    expect(result.html).toContain('alt="Remote image blocked"')
  })

  it('keeps a remote image only when the owner loads images', () => {
    const result = sanitizeHtml(tag, true)
    expect(result.blockedImages).toBe(0)
    expect(result.html).toContain('src="https://track.example.test/p.gif"')
    expect(result.html).toContain('referrerpolicy="no-referrer"')
  })

  it('keeps a small inline image and drops cid, file and svg data images', () => {
    expect(clean('<img src="data:image/png;base64,AAAA" alt="a">')).toContain('data:image/png')
    for (const src of ['cid:logo', 'file:///etc/passwd', 'data:image/svg+xml;base64,AAAA']) {
      expect(clean(`<img src="${src}" alt="a">`)).not.toContain('src=')
    }
  })
})

describe('frameDocument', () => {
  it('puts a strict CSP first and inlines only the hashed stylesheet', () => {
    const doc = frameDocument({ html: '<p>x</p>', blockedImages: 0 }, false)
    expect(doc.indexOf('Content-Security-Policy')).toBeLessThan(doc.indexOf('<style>'))
    expect(doc).toContain(`<style>${FRAME_CSS}</style>`)
    expect(frameCsp(false)).toBe(
      `default-src 'none'; img-src data:; style-src '${FRAME_CSS_HASH}'; base-uri 'none'; form-action 'none'`,
    )
    expect(frameCsp(false)).not.toMatch(/script-src|unsafe/)
  })

  it('allows https images only after the owner asks', () => {
    expect(frameCsp(false)).not.toContain('https:')
    expect(frameCsp(true)).toContain('img-src data: https:')
  })
})
