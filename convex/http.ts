import { httpRouter } from 'convex/server'
import { authComponent, createAuth } from './auth'
import { WEBHOOK_PATH, receiveWebhook } from './inbound'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'
import { isAllowedAccount } from './lib/allowedAccount'
import { convexEnv } from './lib/env'
import { withWideEvent } from './lib/wideEvent'
import { downloadHeaders, originAllowed, preflightHeaders } from './rules/attachmentResponse'

const http = httpRouter()

authComponent.registerRoutes(http, createAuth)
http.route({ path: WEBHOOK_PATH, method: 'POST', handler: httpAction(receiveWebhook) })

const NOT_FOUND = 404
const UNAUTHENTICATED = 401
const FORBIDDEN = 403

function refuse(status: number): Response {
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } })
}

http.route({
  path: '/attachment',
  method: 'OPTIONS',
  handler: httpAction((_ctx, request) => {
    const env = convexEnv()
    const origin = request.headers.get('origin')
    if (!originAllowed(origin, env.siteUrl)) return Promise.resolve(refuse(FORBIDDEN))
    return Promise.resolve(
      new Response(null, { status: 204, headers: preflightHeaders(env.siteUrl) }),
    )
  }),
})

http.route({
  path: '/attachment',
  method: 'GET',
  handler: httpAction((ctx, request) =>
    withWideEvent({ kind: 'http', name: 'http:attachment' }, async (event) => {
      const env = convexEnv()
      const identity = await ctx.auth.getUserIdentity()
      if (identity === null) return refuse(UNAUTHENTICATED)
      if (!isAllowedAccount(identity.email, env.allowedEmail)) return refuse(FORBIDDEN)
      const id = new URL(request.url).searchParams.get('id') ?? ''
      const file = await ctx.runQuery(internal.attachmentFiles.forDownload, { raw: id })
      event.add({ found: file !== null })
      if (file === null) return refuse(NOT_FOUND)
      const blob = await ctx.storage.get(file.storageId)
      if (blob === null) return refuse(NOT_FOUND)
      return new Response(blob, { headers: downloadHeaders(file.fileName, env.siteUrl) })
    }),
  ),
})

export default http
