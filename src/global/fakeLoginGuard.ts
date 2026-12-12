const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]']
const DEPLOYED_APP_ENVS: readonly unknown[] = ['staging', 'production']

export function isLoopbackUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  return LOOPBACK_HOSTS.includes(new URL(value).hostname)
}

export function fakeLoginBuildProblems(source: Readonly<Record<string, unknown>>): string[] {
  if (source['VITE_FAKE_LOGIN'] === undefined || source['VITE_FAKE_LOGIN'] === '') return []
  const problems: string[] = []
  if (DEPLOYED_APP_ENVS.includes(source['APP_ENV'])) {
    problems.push('VITE_FAKE_LOGIN: not allowed when APP_ENV is staging or production')
  }
  for (const name of ['VITE_CONVEX_URL', 'VITE_CONVEX_SITE_URL']) {
    if (!isLoopbackUrl(source[name])) {
      problems.push(`VITE_FAKE_LOGIN: needs ${name} on a loopback host`)
    }
  }
  const site = source['VITE_SITE_URL']
  if (site !== undefined && site !== '' && !isLoopbackUrl(site)) {
    problems.push('VITE_FAKE_LOGIN: needs VITE_SITE_URL on a loopback host')
  }
  return problems
}

export class FakeLoginBuildError extends Error {
  readonly problems: readonly string[]

  constructor(problems: readonly string[]) {
    super(
      ['The fake login is only for a local build:', ...problems.map((p) => `- ${p}`)].join('\n'),
    )
    this.name = 'FakeLoginBuildError'
    this.problems = problems
  }
}

export function assertFakeLoginBuild(source: Readonly<Record<string, unknown>>): void {
  const problems = fakeLoginBuildProblems(source)
  if (problems.length > 0) throw new FakeLoginBuildError(problems)
}
