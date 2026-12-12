export type FlagDefinition = {
  readonly description: string
  readonly defaultValue: boolean
  readonly killSwitch: boolean
}

export const FLAGS = {
  'hello.read_from_db': {
    description: 'Read the greeting from the greetings table instead of the fallback text.',
    defaultValue: true,
    killSwitch: true,
  },
  'mail.ingest': {
    description:
      'Accept Resend webhooks and copy received mail into storage. Off: the webhook answers 503 and Resend retries.',
    defaultValue: false,
    killSwitch: true,
  },
  'mail.purge_trash': {
    description: 'Delete trashed messages that are older than 30 days.',
    defaultValue: true,
    killSwitch: true,
  },
  'mail.purge_orphan_uploads': {
    description: 'Delete stored files that are older than 24 hours and that no row uses.',
    defaultValue: true,
    killSwitch: true,
  },
  'mail.send': {
    description:
      'Send mail through Resend. Off: the send mutation refuses each new mail and the deliver action sends nothing.',
    defaultValue: false,
    killSwitch: true,
  },
} as const satisfies Record<string, FlagDefinition>

export type FlagName = keyof typeof FLAGS

export type FlagSource = 'kill_switch' | 'override' | 'default'

export type FlagResolution = { value: boolean; source: FlagSource }

type Env = Readonly<Record<string, string | undefined>>

export function flagEnvKey(name: string, kind: 'KILL' | 'SET'): string {
  return `FLAG_${kind}_${name.replace(/[^a-z0-9]+/gi, '_').toUpperCase()}`
}

export function flagEnvNames(): readonly string[] {
  return Object.keys(FLAGS).flatMap((name) => [flagEnvKey(name, 'KILL'), flagEnvKey(name, 'SET')])
}

export function resolveFlag(name: FlagName, env: Env): FlagResolution {
  const definition: FlagDefinition = FLAGS[name]
  if (definition.killSwitch && env[flagEnvKey(name, 'KILL')] === '1') {
    return { value: false, source: 'kill_switch' }
  }
  const override = env[flagEnvKey(name, 'SET')]
  if (override === 'true' || override === 'false') {
    return { value: override === 'true', source: 'override' }
  }
  return { value: definition.defaultValue, source: 'default' }
}
