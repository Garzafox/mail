import { internalMutation } from './_generated/server'
import { convexEnv } from './lib/env'
import { resolveFlag } from './lib/flags'
import { nowMs } from './lib/time'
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
