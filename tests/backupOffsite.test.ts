import { execFile, execFileSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const root = resolve(__dirname, '..')
const SAFE_PATH = '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin'
const OWNER = `age1${'q'.repeat(58)}`
const OFFLINE = `age1${'p'.repeat(58)}`
const SOPS_CONFIG = `keys:\n  - &owner ${OWNER}\n  - &offline ${OFFLINE}\n  - &ci_prod age1${'z'.repeat(58)}\n`

type Result = { code: number; out: string }

const temps: string[] = []
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'backup-test-'))
  temps.push(dir)
  return dir
}

function run(script: string, env: Record<string, string>, cwd = root): Promise<Result> {
  return new Promise((done) => {
    execFile(
      'bash',
      [join(root, script)],
      { cwd, env: { PATH: SAFE_PATH, ...env } },
      (error, stdout, stderr) => {
        done({ code: error ? Number(error.code ?? 1) : 0, out: stdout + stderr })
      },
    )
  })
}

function tool(bin: string, name: string, body: string): void {
  writeFileSync(join(bin, name), `#!/bin/bash\n${body}\n`)
  chmodSync(join(bin, name), 0o755)
}

const FAKE_AWS = `
store="$FAKE_S3"
args=()
while [ $# -gt 0 ]; do
  case "$1" in --endpoint-url) shift 2 ;; --no-progress) shift ;; *) args+=("$1"); shift ;; esac
done
key() { printf '%s' "\${1#s3://*/}"; }
case "\${args[1]}" in
  cp) mkdir -p "$store/$(dirname "$(key "\${args[3]}")")"; cp "\${args[2]}" "$store/$(key "\${args[3]}")" ;;
  ls) for f in "$store/$(key "\${args[2]}")"*; do [ -f "$f" ] && echo "2026-12-11 09:00:00 1 $(basename "$f")"; done; true ;;
  rm) rm "$store/$(key "\${args[2]}")" ;;
esac
`

const FAKE_AGE = `
out=""; recipients=""; input=""
while [ $# -gt 0 ]; do
  case "$1" in -r) recipients="$recipients $2"; shift 2 ;; -o) out="$2"; shift 2 ;; *) input="$1"; shift ;; esac
done
{ echo "recipients:$recipients"; cat "$input"; } > "$out"
`

type Setup = { cwd: string; bin: string; store: string; exportFile: string }

function setup(exportBytes = 'PK zip data', config = SOPS_CONFIG): Setup {
  const cwd = tempDir()
  const bin = tempDir()
  const store = tempDir()
  writeFileSync(join(cwd, '.sops.yaml'), config)
  const exportFile = join(cwd, 'export.zip')
  writeFileSync(exportFile, exportBytes)
  tool(bin, 'aws', FAKE_AWS)
  tool(bin, 'age', FAKE_AGE)
  return { cwd, bin, store, exportFile }
}

function upload(s: Setup, env: Record<string, string> = {}): Promise<Result> {
  return run(
    '.github/scripts/backup-upload.sh',
    {
      PATH: `${s.bin}:${SAFE_PATH}`,
      FAKE_S3: s.store,
      EXPORT_FILE: s.exportFile,
      BACKUP_S3_BUCKET: 'bucket',
      BACKUP_S3_ENDPOINT: 'https://example.test',
      BACKUP_NAME: '20261211T090000Z-abcdef1',
      ...env,
    },
    s.cwd,
  )
}

const stored = (s: Setup) =>
  existsSync(join(s.store, 'convex')) ? readdirSync(join(s.store, 'convex')).sort() : []

describe('backup-upload.sh', () => {
  it('encrypts to the owner and offline keys, uploads, and leaves no plaintext', async () => {
    const s = setup()
    const { code, out } = await upload(s)
    expect(code, out).toBe(0)
    expect(stored(s)).toEqual(['20261211T090000Z-abcdef1.zip.age'])
    const object = readFileSync(join(s.store, 'convex', '20261211T090000Z-abcdef1.zip.age'), 'utf8')
    expect(object).toContain(`recipients: ${OWNER} ${OFFLINE}`)
    expect(object).not.toContain('age1zzz')
    expect(existsSync(s.exportFile)).toBe(false)
    expect(existsSync(`${s.exportFile}.age`)).toBe(false)
  })

  it('keeps only the newest KEEP backups', async () => {
    const s = setup()
    mkdirSync(join(s.store, 'convex'))
    for (const day of ['01', '02', '03']) {
      writeFileSync(join(s.store, 'convex', `202612${day}T090000Z-0000000.zip.age`), 'old')
    }
    writeFileSync(join(s.store, 'convex', 'notes.txt'), 'not a backup')
    const { code, out } = await upload(s, { KEEP: '2' })
    expect(code, out).toBe(0)
    expect(out).toContain('Removed 2.')
    expect(stored(s)).toEqual([
      '20261203T090000Z-0000000.zip.age',
      '20261211T090000Z-abcdef1.zip.age',
      'notes.txt',
    ])
  })

  it('refuses an export over the size limit and uploads nothing', async () => {
    const s = setup('x'.repeat(2048))
    const { code, out } = await upload(s, { MAX_BYTES: '1024' })
    expect(code).not.toBe(0)
    expect(out).toContain('Backup too large')
    expect(stored(s)).toEqual([])
    expect(existsSync(s.exportFile)).toBe(false)
  })

  it('refuses to encrypt when a recipient is a placeholder', async () => {
    const s = setup(
      'PK',
      'keys:\n  - &owner PLACEHOLDER_AGE_KEY_OWNER\n  - &offline PLACEHOLDER_AGE_KEY_OFFLINE\n',
    )
    const { code, out } = await upload(s)
    expect(code).not.toBe(0)
    expect(out).toContain('no age public key for the alias owner')
    expect(stored(s)).toEqual([])
  })

  it('refuses an empty export', async () => {
    const s = setup('')
    const { code, out } = await upload(s)
    expect(code).not.toBe(0)
    expect(out).toContain('empty or absent')
  })

  it('refuses a KEEP outside 1 to 90', async () => {
    for (const keep of ['0', '91', 'all']) {
      const { code } = await upload(setup(), { KEEP: keep })
      expect(code).not.toBe(0)
    }
  })

  const hasAge = existsSync('/opt/homebrew/bin/age') || existsSync('/usr/bin/age')
  it.skipIf(!hasAge)('makes a file that the offline key opens (real age)', async () => {
    const keys = tempDir()
    const makeKey = (name: string) => {
      const identity = join(keys, name)
      execFileSync('age-keygen', ['-o', identity], { env: { PATH: SAFE_PATH }, stdio: 'ignore' })
      const recipient = execFileSync('age-keygen', ['-y', identity], { env: { PATH: SAFE_PATH } })
        .toString()
        .trim()
      return { identity, recipient }
    }
    const owner = makeKey('owner.txt')
    const offline = makeKey('offline.txt')
    const identity = offline.identity
    const s = setup(
      'PK real export',
      `keys:\n  - &owner ${owner.recipient}\n  - &offline ${offline.recipient}\n`,
    )
    rmSync(join(s.bin, 'age'))
    const { code, out } = await upload(s)
    expect(code, out).toBe(0)
    const object = join(s.store, 'convex', '20261211T090000Z-abcdef1.zip.age')
    expect(readFileSync(object, 'utf8')).not.toContain('PK real export')
    const plain = execFileSync('age', ['-d', '-i', identity, object], { env: { PATH: SAFE_PATH } })
    expect(plain.toString()).toBe('PK real export')
  })
})

describe('backup-preflight.sh', () => {
  const READY = {
    SOPS_AGE_KEY: 'AGE-SECRET-KEY-TEST',
    BACKUP_S3_ACCESS_KEY_ID: 'id',
    BACKUP_S3_SECRET_ACCESS_KEY: 'secret',
    BACKUP_S3_ENDPOINT: 'https://example.test',
    BACKUP_S3_BUCKET: 'bucket',
  }

  async function preflight(env: Record<string, string>, sopsValue = 'prod:key') {
    const cwd = tempDir()
    mkdirSync(join(cwd, 'secrets'))
    writeFileSync(join(cwd, 'secrets', 'prod.ci.enc.yaml'), 'ciphertext')
    const bin = tempDir()
    tool(bin, 'sops', sopsValue === 'fail' ? 'exit 1' : `printf '%s' '${sopsValue}'`)
    const output = join(tempDir(), 'output')
    writeFileSync(output, '')
    const result = await run(
      '.github/scripts/backup-preflight.sh',
      { PATH: `${bin}:${SAFE_PATH}`, GITHUB_OUTPUT: output, ...env },
      cwd,
    )
    return { ...result, output: readFileSync(output, 'utf8') }
  }

  it('is ready when every secret and variable is there', async () => {
    const result = await preflight(READY)
    expect(result.code, result.out).toBe(0)
    expect(result.output).toBe('ready=true\n')
  })

  it('skips green and names each absent secret or variable', async () => {
    const result = await preflight({ SOPS_AGE_KEY: 'AGE-SECRET-KEY-TEST' })
    expect(result.code).toBe(0)
    expect(result.output).toBe('ready=false\n')
    expect(result.out).toContain(
      'no value for: BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY BACKUP_S3_ENDPOINT BACKUP_S3_BUCKET.',
    )
  })

  it('skips green when CONVEX_DEPLOY_KEY is still a placeholder', async () => {
    const result = await preflight(READY, 'PLACEHOLDER')
    expect(result.code).toBe(0)
    expect(result.output).toBe('ready=false\n')
    expect(result.out).toContain('no real value for CONVEX_DEPLOY_KEY')
  })

  it('fails red when the key cannot decrypt the file', async () => {
    const result = await preflight(READY, 'fail')
    expect(result.code).not.toBe(0)
    expect(result.out).toContain('cannot decrypt')
  })
})

type Step = { if?: string; id?: string; name?: string; uses?: string }
type Job = {
  environment?: unknown
  permissions?: unknown
  concurrency?: unknown
  steps?: Step[]
}
type Workflow = { on?: Record<string, unknown>; jobs?: Record<string, Job> }

function isWorkflow(value: unknown): value is Workflow {
  return typeof value === 'object' && value !== null
}

describe('backup-offsite.yml', () => {
  const source = readFileSync(join(root, '.github/workflows/backup-offsite.yml'), 'utf8')
  const parsed: unknown = parse(source)
  const workflow: Workflow = isWorkflow(parsed) ? parsed : {}
  const backup = workflow.jobs?.['backup'] ?? {}
  const steps = backup.steps ?? []

  it('runs each night and by hand', () => {
    expect(Object.keys(workflow.on ?? {}).sort()).toEqual(['schedule', 'workflow_dispatch'])
  })

  it('reads its secrets from the production environment with read-only access', () => {
    expect(backup.environment).toBe('production')
    expect(backup.permissions).toEqual({ contents: 'read' })
    const names = new Set([...source.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]))
    expect(names).toEqual(
      new Set(['SOPS_AGE_KEY', 'BACKUP_S3_ACCESS_KEY_ID', 'BACKUP_S3_SECRET_ACCESS_KEY']),
    )
  })

  it('gates each step after the preflight, except the plaintext cleanup', () => {
    const index = steps.findIndex((step) => step.id === 'preflight')
    expect(index).toBeGreaterThan(0)
    for (const step of steps.slice(index + 1)) {
      const condition = step.if ?? ''
      if (step.name === 'Remove the plaintext export') expect(condition).toBe('always()')
      else expect(condition).toContain("steps.preflight.outputs.ready == 'true'")
    }
  })
})
