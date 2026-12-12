import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalAction } from './_generated/server'
import { emailOf, messageIdOf } from './lib/brand'
import { convexEnv } from './lib/env'
import { fakeLoginEnabled } from './lib/fakeLogin'
import { nowMs } from './lib/time'
import { withWideEvent } from './lib/wideEvent'

export const SEED_SUBJECT = 'Plans for the local test'
export const SEED_BODY = 'This message comes from the local seed. It is not real mail.'
const SEED_SENDER = 'sender@example.test'
const SEED_MESSAGE_ID = 'e2e-seed-1@example.test'

export const seed = internalAction({
  args: {},
  returns: v.boolean(),
  handler: (ctx) =>
    withWideEvent({ kind: 'job', name: 'e2eSeed:seed' }, async (event) => {
      const env = convexEnv()
      const allowed = fakeLoginEnabled(env)
      event.add({ allowed })
      const from = emailOf(SEED_SENDER)
      const messageId = messageIdOf(SEED_MESSAGE_ID)
      if (!allowed || env.allowedEmail === undefined || from === null || messageId === null) {
        return false
      }
      const stored = await ctx.runMutation(internal.ingest.storeMessage, {
        messageId,
        direction: 'inbound',
        references: [],
        from,
        to: [env.allowedEmail],
        cc: [],
        bcc: [],
        subject: SEED_SUBJECT,
        bodyText: SEED_BODY,
        sortAt: nowMs(),
        attachments: [],
      })
      event.add({ created: stored.created })
      return true
    }),
})
