import { defineHandler } from 'nitro'
import { loadServerConfig } from '../config.ts'
import { buildHealth } from '../health.ts'

const health = buildHealth(loadServerConfig())

export default defineHandler((event) => {
  event.res.headers.set('cache-control', 'no-store')
  return health
})
