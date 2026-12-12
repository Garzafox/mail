import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalMutation, type MutationCtx } from './_generated/server'
import { convexEnv } from './lib/env'
import { resolveFlag } from './lib/flags'
import { DAY_MS, nowMs } from './lib/time'
import { withWideEvent } from './lib/wideEvent'
import { isTrashExpired, trashCutoff } from './rules/folders'
import { expiredTrash, purgeMessage } from './writes/messages'

const PURGE_BATCH = 100

export const purgeTrash = internalMutation({
  args: {},
  handler: (ctx) =>
    withWideEvent({ kind: 'job', name: 'mailCleanup:purgeTrash' }, async (event) => {
      const flag = resolveFlag('mail.purge_trash', convexEnv().flags)
      event.add({ flag_value: flag.value, flag_source: flag.source })
      if (!flag.value) return 0
      const now = nowMs()
      const rows = await expiredTrash(ctx, trashCutoff(now), PURGE_BATCH)
      const due = rows.filter((row) => isTrashExpired(row.trashedAt, now))
      for (const row of due) await purgeMessage(ctx, row)
      event.add({ purged: due.length, batch_full: rows.length === PURGE_BATCH })
      return due.length
    }),
})

const ORPHAN_PAGE = 100
const ORPHAN_MAX_PAGES = 20
const ORPHAN_MIN_AGE_MS = DAY_MS

async function isReferenced(ctx: MutationCtx, id: Id<'_storage'>): Promise<boolean> {
  const attachment = await ctx.db
    .query('attachments')
    .withIndex('by_storage', (q) => q.eq('storageId', id))
    .first()
  if (attachment !== null) return true
  const text = await ctx.db
    .query('messages')
    .withIndex('by_body_text_file', (q) => q.eq('bodyTextFile', id))
    .first()
  if (text !== null) return true
  const html = await ctx.db
    .query('messages')
    .withIndex('by_body_html_file', (q) => q.eq('bodyHtmlFile', id))
    .first()
  return html !== null
}

export const purgeOrphanUploads = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())), pages: v.optional(v.number()) },
  handler: (ctx, args) =>
    withWideEvent({ kind: 'job', name: 'mailCleanup:purgeOrphanUploads' }, async (event) => {
      const flag = resolveFlag('mail.purge_orphan_uploads', convexEnv().flags)
      event.add({ flag_value: flag.value, flag_source: flag.source })
      if (!flag.value) return 0
      const cutoff = nowMs() - ORPHAN_MIN_AGE_MS
      const page = await ctx.db.system
        .query('_storage')
        .withIndex('by_creation_time', (q) => q.lt('_creationTime', cutoff))
        .order('asc')
        .paginate({ numItems: ORPHAN_PAGE, cursor: args.cursor ?? null })
      let deleted = 0
      for (const file of page.page) {
        if (await isReferenced(ctx, file._id)) continue
        await ctx.storage.delete(file._id)
        deleted += 1
      }
      const pages = (args.pages ?? 0) + 1
      const more = !page.isDone && pages < ORPHAN_MAX_PAGES
      if (more) {
        await ctx.scheduler.runAfter(0, internal.mailCleanup.purgeOrphanUploads, {
          cursor: page.continueCursor,
          pages,
        })
      }
      event.add({
        scanned: page.page.length,
        deleted,
        pages,
        max_pages: ORPHAN_MAX_PAGES,
        truncated: !page.isDone && !more,
      })
      return deleted
    }),
})
