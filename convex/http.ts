import { httpRouter, type Auth } from 'convex/server'
import { authComponent, createAuth } from './auth'
import { WEBHOOK_PATH, receiveWebhook } from './inbound'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'
import { isAllowedIdentity } from './lib/allowedAccount'
import { convexEnv } from './lib/env'
import { withWideEvent } from './lib/wideEvent'
import {
  bodyHeaders,
  downloadHeaders,
  originAllowed,
  preflightHeaders,
} from './rules/attachmentResponse'

const http = httpRouter()

authComponent.registerRoutes(http, createAuth)
http.route({ path: WEBHOOK_PATH, method: 'POST', handler: httpAction(receiveWebhook) })

const NOT_FOUND = 404
const UNAUTHENTICATED = 401
const FORBIDDEN = 403

function refuse(status: number): Response {
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } })
}

async function refusal(auth: Auth): Promise<Response | null> {
  const identity = await auth.getUserIdentity()
  if (identity === null) return refuse(UNAUTHENTICATED)
  if (!isAllowedIdentity(identity, convexEnv().allowedEmail)) return refuse(FORBIDDEN)
  return null
}

for (const path of ['/attachment', '/body']) {
  http.route({
    path,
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
}

http.route({
  path: '/attachment',
  method: 'GET',
  handler: httpAction((ctx, request) =>
    withWideEvent({ kind: 'http', name: 'http:attachment' }, async (event) => {
      const refused = await refusal(ctx.auth)
      if (refused !== null) return refused
      const id = new URL(request.url).searchParams.get('id') ?? ''
      const file = await ctx.runQuery(internal.attachmentFiles.forDownload, { raw: id })
      event.add({ found: file !== null })
      if (file === null) return refuse(NOT_FOUND)
      const blob = await ctx.storage.get(file.storageId)
      if (blob === null) return refuse(NOT_FOUND)
      return new Response(blob, { headers: downloadHeaders(file.fileName, convexEnv().siteUrl) })
    }),
  ),
})

http.route({
  path: '/body',
  method: 'GET',
  handler: httpAction((ctx, request) =>
    withWideEvent({ kind: 'http', name: 'http:body' }, async (event) => {
      const refused = await refusal(ctx.auth)
      if (refused !== null) return refused
      const params = new URL(request.url).searchParams
      const part = params.get('part')
      if (part !== 'text' && part !== 'html') return refuse(NOT_FOUND)
      const storageId = await ctx.runQuery(internal.attachmentFiles.bodyForDownload, {
        raw: params.get('id') ?? '',
        part,
      })
      event.add({ found: storageId !== null, part })
      if (storageId === null) return refuse(NOT_FOUND)
      const blob = await ctx.storage.get(storageId)
      if (blob === null) return refuse(NOT_FOUND)
      return new Response(await blob.text(), { headers: bodyHeaders(convexEnv().siteUrl) })
    }),
  ),
})

export default http
