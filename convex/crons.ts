import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

crons.daily(
  'reconcile received mail',
  { hourUTC: 6, minuteUTC: 15 },
  internal.inbound.reconcileReceived,
)
crons.daily('prune webhook log', { hourUTC: 6, minuteUTC: 45 }, internal.ingest.pruneOldWebhookLog)

export default crons
