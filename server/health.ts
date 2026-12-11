import type { ServerConfig } from './config.ts'

export type Health = Readonly<{ status: 'ok'; sha: string; env: ServerConfig['appEnv'] }>

export function buildHealth(config: ServerConfig): Health {
  return { status: 'ok', sha: config.sourceCommit ?? 'unknown', env: config.appEnv }
}
