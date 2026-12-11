import DOMPurify from 'dompurify'
import { FRAME_CSS, FRAME_CSS_HASH } from '../../global/mailFrame.ts'

const ALLOWED_TAGS = [
  'a',
  'abbr',
  'b',
  'blockquote',
  'br',
  'caption',
  'center',
  'cite',
  'code',
  'col',
  'colgroup',
  'dd',
  'div',
  'dl',
  'dt',
  'em',
  'font',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'li',
  'ol',
  'p',
  'pre',
  'q',
  's',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'u',
  'ul',
]

const ALLOWED_ATTR = [
  'align',
  'alt',
  'bgcolor',
  'border',
  'cellpadding',
  'cellspacing',
  'color',
  'colspan',
  'dir',
  'height',
  'href',
  'lang',
  'rel',
  'rowspan',
  'size',
  'src',
  'target',
  'title',
  'valign',
  'width',
]

const LINK_SCHEME = /^(?:https?:|mailto:|tel:)/i
const REMOTE_IMAGE = /^https?:\/\//i
const INLINE_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i
const BLOCKED_ALT = 'Remote image blocked'

export const SANDBOX = 'allow-popups allow-popups-to-escape-sandbox'

export type SanitizedBody = Readonly<{ html: string; blockedImages: number }>

function fixLink(element: Element): void {
  const href = element.getAttribute('href')
  if (href !== null && !LINK_SCHEME.test(href.trim())) element.removeAttribute('href')
  element.setAttribute('target', '_blank')
  element.setAttribute('rel', 'noopener noreferrer')
}

function fixImage(element: Element, loadImages: boolean): boolean {
  const src = (element.getAttribute('src') ?? '').trim()
  if (INLINE_IMAGE.test(src)) return false
  if (REMOTE_IMAGE.test(src)) {
    if (loadImages) {
      element.setAttribute('referrerpolicy', 'no-referrer')
      return false
    }
    element.removeAttribute('src')
    if (!element.getAttribute('alt')) element.setAttribute('alt', BLOCKED_ALT)
    return true
  }
  element.removeAttribute('src')
  return false
}

export function sanitizeHtml(input: string, loadImages: boolean): SanitizedBody {
  if (!DOMPurify.isSupported) return { html: '', blockedImages: 0 }
  const purifier = DOMPurify(window)
  let blockedImages = 0
  purifier.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') fixLink(node)
    if (node.tagName === 'IMG' && fixImage(node, loadImages)) blockedImages += 1
  })
  const html = purifier.sanitize(input, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|data:image\/)/i,
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'meta', 'link', 'base'],
    FORBID_ATTR: ['style', 'srcset', 'background', 'ping', 'action', 'formaction'],
    KEEP_CONTENT: true,
    WHOLE_DOCUMENT: false,
    RETURN_TRUSTED_TYPE: false,
  })
  return { html, blockedImages }
}

export function frameCsp(loadImages: boolean): string {
  const images = loadImages ? 'data: https:' : 'data:'
  return `default-src 'none'; img-src ${images}; style-src '${FRAME_CSS_HASH}'; base-uri 'none'; form-action 'none'`
}

export function frameDocument(body: SanitizedBody, loadImages: boolean): string {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${frameCsp(loadImages)}">`,
    '<meta name="referrer" content="no-referrer">',
    '<meta name="color-scheme" content="light">',
    `<style>${FRAME_CSS}</style></head><body>${body.html}</body></html>`,
  ].join('')
}
