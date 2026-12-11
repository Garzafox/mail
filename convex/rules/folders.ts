import { MAIL_LIMITS } from '../lib/mailLimits'

const DAY_MS = 24 * 60 * 60 * 1000

export type Folder = 'inbox' | 'sent' | 'archive' | 'trash'
export type FolderAction = 'archive' | 'trash' | 'restore'

export type Placement = { folder: Folder; trashedAt: number | undefined }

export type Placeable = { folder: Folder; direction: 'inbound' | 'outbound' }

export function nextPlacement(
  action: FolderAction,
  message: Placeable,
  now: number,
): Placement | null {
  if (action === 'archive') {
    return message.folder === 'inbox' ? { folder: 'archive', trashedAt: undefined } : null
  }
  if (action === 'trash') {
    return message.folder === 'trash' ? null : { folder: 'trash', trashedAt: now }
  }
  if (message.folder === 'inbox' || message.folder === 'sent') return null
  return { folder: message.direction === 'inbound' ? 'inbox' : 'sent', trashedAt: undefined }
}

export function trashCutoff(now: number): number {
  return now - MAIL_LIMITS.trashRetentionDays * DAY_MS
}

export function isTrashExpired(trashedAt: number | undefined, now: number): boolean {
  return trashedAt !== undefined && trashedAt <= trashCutoff(now)
}
