import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { EnvConfigError, loadServerConfig, type ServerConfig } from './config.ts'
import { createHandler } from './handler.ts'

function loadOrExit(): ServerConfig {
  try {
    return loadServerConfig()
  } catch (error) {
    if (error instanceof EnvConfigError) {
      console.error(error.message)
      process.exit(1)
    }
    throw error
  }
}

const config = loadOrExit()
const root = resolve('dist')
const env = {
  SOURCE_COMMIT: config.sourceCommit,
  APP_ENV: config.appEnv,
  VITE_CONVEX_URL: config.convexUrl,
}

createServer(createHandler({ root, env })).listen(config.port, () => {
  console.log(JSON.stringify({ event: 'server_started', port: config.port }))
})
