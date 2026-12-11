import { httpRouter } from 'convex/server'
import { httpAction } from './_generated/server'
import { authComponent, createAuth } from './auth'
import { WEBHOOK_PATH, receiveWebhook } from './inbound'

const http = httpRouter()

authComponent.registerRoutes(http, createAuth)
http.route({ path: WEBHOOK_PATH, method: 'POST', handler: httpAction(receiveWebhook) })

export default http
