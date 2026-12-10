import { v } from 'convex/values'

export const fields = {
  email: v.string(),
  inviteToken: v.optional(v.string()),
}
