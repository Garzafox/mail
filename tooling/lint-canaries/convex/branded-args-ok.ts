import { v } from 'convex/values'
import { brandedString } from 'convex-helpers/validators'
import { vEmail } from '../../../convex/lib/brand.ts'

export const definition = {
  args: {
    email: vEmail,
    emails: v.array(vEmail),
    token: brandedString('SessionToken'),
    userId: v.id('users'),
    name: v.string(),
  },
}
