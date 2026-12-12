import type { BetterAuthPlugin, User } from 'better-auth'
import { APIError, createAuthEndpoint } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { fakeLoginMode, type FakeLoginMode } from '../rules/fakeLogin'
import type { ConvexEnv } from './env'
import { dateOf, nowMs } from './time'

export const FAKE_LOGIN_PATH = '/fake-login'
export const FAKE_LOGIN_NAME = 'Local test owner'

export class FakeLoginConfigError extends Error {
  constructor() {
    super('E2E_FAKE_LOGIN_OUTSIDE_LOCAL')
    this.name = 'FakeLoginConfigError'
  }
}

export function fakeLoginModeOf(env: ConvexEnv): FakeLoginMode {
  return fakeLoginMode({ requested: env.fakeLogin, appEnv: env.appEnv, siteUrl: env.siteUrl })
}

export function fakeLoginEnabled(env: ConvexEnv): boolean {
  const mode = fakeLoginModeOf(env)
  if (mode === 'refused') throw new FakeLoginConfigError()
  return mode === 'on'
}

function fakeLoginPlugin(env: ConvexEnv): BetterAuthPlugin {
  return {
    id: 'fake-login',
    endpoints: {
      fakeLogin: createAuthEndpoint(FAKE_LOGIN_PATH, { method: 'POST' }, async (ctx) => {
        const email = env.allowedEmail
        if (!fakeLoginEnabled(env) || email === undefined) throw new APIError('NOT_FOUND')
        const known = await ctx.context.internalAdapter.findUserByEmail(email)
        const now = dateOf(nowMs())
        const user =
          known?.user ??
          (await ctx.context.adapter.create<User>({
            model: 'user',
            data: {
              email,
              emailVerified: true,
              name: FAKE_LOGIN_NAME,
              createdAt: now,
              updatedAt: now,
            },
          }))
        const session = await ctx.context.internalAdapter.createSession(user.id, false)
        await setSessionCookie(ctx, { session, user })
        return ctx.json({ ok: true })
      }),
    },
  }
}

export function fakeLoginPlugins(env: ConvexEnv): BetterAuthPlugin[] {
  return fakeLoginEnabled(env) ? [fakeLoginPlugin(env)] : []
}
