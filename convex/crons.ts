import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

crons.daily(
  'reconcile received mail',
  { hourUTC: 6, minuteUTC: 15 },
  internal.inbound.reconcileReceived,
)
crons.daily('prune webhook log', { hourUTC: 6, minuteUTC: 45 }, internal.ingest.pruneOldWebhookLog)
crons.daily('empty old trash', { hourUTC: 7, minuteUTC: 0 }, internal.mailCleanup.purgeTrash)
crons.daily(
  'delete orphan uploads',
  { hourUTC: 7, minuteUTC: 30 },
  internal.mailCleanup.purgeOrphanUploads,
  {},
)

export default crons
