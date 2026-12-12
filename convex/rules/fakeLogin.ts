export const FAKE_LOGIN_APP_ENVS = ['development', 'local', 'ci', 'test'] as const

const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]']

export type FakeLoginInput = Readonly<{
  requested: boolean
  appEnv: string | undefined
  siteUrl: string
}>

export type FakeLoginMode = 'off' | 'on' | 'refused'

export function isLoopbackUrl(value: string | undefined): boolean {
  if (value === undefined || !URL.canParse(value)) return false
  const url = new URL(value)
  return (
    (url.protocol === 'http:' || url.protocol === 'https:') && LOOPBACK_HOSTS.includes(url.hostname)
  )
}

function isLocalAppEnv(appEnv: string | undefined): boolean {
  return FAKE_LOGIN_APP_ENVS.some((name) => name === appEnv)
}

export function fakeLoginMode(input: FakeLoginInput): FakeLoginMode {
  if (!input.requested) return 'off'
  return isLocalAppEnv(input.appEnv) && isLoopbackUrl(input.siteUrl) ? 'on' : 'refused'
}
