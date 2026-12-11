import { MAIL_LIMITS, utf8Bytes } from '../lib/mailLimits'

export type BodyPlan = {
  inlineText: string | undefined
  inlineHtml: string | undefined
  fileText: string | undefined
  fileHtml: string | undefined
}

export function planBodies(text: string | undefined, html: string | undefined): BodyPlan {
  const textBytes = text === undefined ? 0 : utf8Bytes(text)
  const htmlBytes = html === undefined ? 0 : utf8Bytes(html)
  if (textBytes + htmlBytes <= MAIL_LIMITS.inlineBodyBytes) {
    return { inlineText: text, inlineHtml: html, fileText: undefined, fileHtml: undefined }
  }
  const smaller = Math.min(textBytes, htmlBytes)
  if (smaller <= MAIL_LIMITS.inlineBodyBytes && htmlBytes >= textBytes) {
    return { inlineText: text, inlineHtml: undefined, fileText: undefined, fileHtml: html }
  }
  if (smaller <= MAIL_LIMITS.inlineBodyBytes) {
    return { inlineText: undefined, inlineHtml: html, fileText: text, fileHtml: undefined }
  }
  return { inlineText: undefined, inlineHtml: undefined, fileText: text, fileHtml: html }
}

export function snippetOf(text: string | undefined): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim()
  return flat.slice(0, MAIL_LIMITS.snippetChars)
}
