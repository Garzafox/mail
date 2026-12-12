export const OCTET_STREAM = 'application/octet-stream'

const TYPE_BY_EXTENSION: Readonly<Record<string, string>> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
  json: 'application/json',
}

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase()
}

export function checkedContentType(fileName: string, stored: string | undefined): string {
  if (stored === undefined) return OCTET_STREAM
  const base = (stored.split(';')[0] ?? '').trim().toLowerCase()
  if (base === OCTET_STREAM) return OCTET_STREAM
  const expected = TYPE_BY_EXTENSION[extensionOf(fileName)]
  if (expected === undefined) return OCTET_STREAM
  return expected === base ? base : OCTET_STREAM
}
