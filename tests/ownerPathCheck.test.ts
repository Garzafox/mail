import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { judge } from '../.github/actions/owner-path-check/check.ts'
import { ownedPaths } from '../.github/actions/owner-path-check/codeowners.ts'

const root = resolve(__dirname, '..')
const script = join(root, '.github/actions/owner-path-check/check.ts')
const workflow = readFileSync(join(root, '.github/workflows/owner-path.yml'), 'utf8')
const repoCodeowners = readFileSync(join(root, '.github/CODEOWNERS'), 'utf8')

const owned = (codeowners: string, path: string) => ownedPaths(codeowners, [path]).length === 1

describe('ownedPaths', () => {
  it('matches a folder pattern and everything under it', () => {
    expect(owned('/convex/schema/ @a', 'convex/schema/users.ts')).toBe(true)
    expect(owned('/convex/schema/ @a', 'convex/schema/deep/x.ts')).toBe(true)
    expect(owned('/convex/schema/ @a', 'convex/schema.ts')).toBe(false)
    expect(owned('/convex/schema/ @a', 'convex/schemas/x.ts')).toBe(false)
    expect(owned('/convex/schema/ @a', 'src/convex/schema/x.ts')).toBe(false)
  })

  it('matches a single file and nothing else', () => {
    expect(owned('/Dockerfile @a', 'Dockerfile')).toBe(true)
    expect(owned('/Dockerfile @a', 'Dockerfile.dev')).toBe(false)
    expect(owned('/Dockerfile @a', 'ops/Dockerfile')).toBe(false)
    expect(owned('/server.mjs @a', 'server.mjs.bak')).toBe(false)
  })

  it('matches a pattern without a slash at any depth', () => {
    expect(owned('Dockerfile @a', 'ops/Dockerfile')).toBe(true)
    expect(owned('*.sql @a', 'db/a.sql')).toBe(true)
    expect(owned('*.sql @a', 'a.sql')).toBe(true)
    expect(owned('*.sql @a', 'a.sqlx')).toBe(false)
  })

  it('anchors a pattern with a slash in the middle', () => {
    expect(owned('docs/adr @a', 'docs/adr/x.md')).toBe(true)
    expect(owned('docs/adr @a', 'src/docs/adr/x.md')).toBe(false)
  })

  it('keeps * inside one folder and lets ** cross folders', () => {
    expect(owned('/ops/*.sh @a', 'ops/a.sh')).toBe(true)
    expect(owned('/ops/*.sh @a', 'ops/vps/a.sh')).toBe(false)
    expect(owned('/ops/**/*.sh @a', 'ops/a.sh')).toBe(true)
    expect(owned('/ops/**/*.sh @a', 'ops/vps/deep/a.sh')).toBe(true)
    expect(owned('**/secret.json @a', 'secret.json')).toBe(true)
    expect(owned('**/secret.json @a', 'a/b/secret.json')).toBe(true)
    expect(owned('/ops/** @a', 'ops/a/b.sh')).toBe(true)
    expect(owned('/ops/** @a', 'ops')).toBe(false)
    expect(owned('/a?.ts @a', 'ab.ts')).toBe(true)
    expect(owned('/a?.ts @a', 'a/.ts')).toBe(false)
    expect(owned('* @a', 'any/file.ts')).toBe(true)
  })

  it('treats dots and other regex characters as plain text', () => {
    expect(owned('/.env.example @a', '.env.example')).toBe(true)
    expect(owned('/.env.example @a', 'xenvXexample')).toBe(false)
  })

  it('lets the last matching line win', () => {
    const codeowners = ['/ops/ @a', '/ops/public/', '/ops/public/keep.sh @b'].join('\n')
    expect(owned(codeowners, 'ops/a.sh')).toBe(true)
    expect(owned(codeowners, 'ops/public/a.sh')).toBe(false)
    expect(owned(codeowners, 'ops/public/keep.sh')).toBe(true)
  })

  it('skips comment lines, blank lines and inline comments', () => {
    expect(owned('# /ops/ @a\n\n/ops/ # @a', 'ops/a.sh')).toBe(false)
    expect(owned('/ops/ @a # note', 'ops/a.sh')).toBe(true)
  })

  it('reads the owner paths of the repo CODEOWNERS', () => {
    const paths = [
      '.github/workflows/ci.yml',
      '.github/actions/toolchain/action.yml',
      '.github/CODEOWNERS',
      '.github/rulesets/require-pr.json',
      'convex/schema.ts',
      'convex/lib/functions.ts',
      'server/config.ts',
      'docs/runbooks/deploy.md',
      'CLAUDE.md',
      'STANDARDS.md',
    ]
    expect(ownedPaths(repoCodeowners, paths)).toEqual(paths)
    expect(
      ownedPaths(repoCodeowners, [
        'src/routes/index.tsx',
        'convex/users.ts',
        'docs/adr/0001-record-decisions.md',
        '.github/scripts/health-gate.sh',
      ]),
    ).toEqual([])
  })
})

describe('judge', () => {
  it('passes when no owner path changed', () => {
    expect(judge([], false).pass).toBe(true)
  })

  it('passes with the label and names the files', () => {
    const verdict = judge(['Dockerfile'], true)
    expect(verdict.pass).toBe(true)
    expect(verdict.lines).toContain('- Dockerfile')
  })

  it('fails without the label, names each file and asks for the label', () => {
    const verdict = judge(['Dockerfile', 'ops/a.sh'], false)
    expect(verdict.pass).toBe(false)
    expect(verdict.lines).toContain('- Dockerfile')
    expect(verdict.lines).toContain('- ops/a.sh')
    expect(verdict.lines.join('\n')).toContain('Add the label `owner-merge`')
  })
})

describe('check.ts on a git repository', { timeout: 30_000 }, () => {
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })

  const git = (cwd: string, ...args: string[]) =>
    execFileSync(
      'git',
      ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8' },
    ).trim()

  const commit = (cwd: string, files: Record<string, string | null>) => {
    for (const [path, text] of Object.entries(files)) {
      const full = join(cwd, path)
      if (text === null) {
        rmSync(full)
        continue
      }
      mkdirSync(dirname(full), { recursive: true })
      writeFileSync(full, text)
    }
    git(cwd, 'add', '-A')
    git(cwd, 'commit', '-q', '-m', 'c')
    return git(cwd, 'rev-parse', 'HEAD')
  }

  const setup = () => {
    const cwd = mkdtempSync(join(tmpdir(), 'owner-path-'))
    dirs.push(cwd)
    git(cwd, 'init', '-q', '-b', 'main')
    const base = commit(cwd, {
      '.github/CODEOWNERS': '/ops/ @a\n/Dockerfile @a\n',
      'ops/a.sh': 'echo a\n',
      'src/a.ts': 'a\n',
    })
    return { cwd, base }
  }

  const run = (cwd: string, baseSha: string, headSha: string, label: boolean) =>
    spawnSync(
      'env',
      [
        `BASE_SHA=${baseSha}`,
        `HEAD_SHA=${headSha}`,
        `OWNER_MERGE=${String(label)}`,
        process.execPath,
        script,
      ],
      { cwd, encoding: 'utf8' },
    )

  it('fails on an owner path without the label and passes with it', () => {
    const { cwd, base } = setup()
    const head = commit(cwd, { 'ops/a.sh': 'echo b\n', 'src/a.ts': 'b\n' })
    const without = run(cwd, base, head, false)
    expect(without.status).toBe(1)
    expect(without.stdout).toContain('- ops/a.sh')
    expect(without.stdout).not.toContain('src/a.ts')
    expect(without.stderr).toContain('::error title=Owner path::')
    expect(run(cwd, base, head, true).status).toBe(0)
  })

  it('passes when no owner path changed', () => {
    const { cwd, base } = setup()
    const head = commit(cwd, { 'src/a.ts': 'b\n' })
    const result = run(cwd, base, head, false)
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('No owner path changed.')
  })

  it('reads CODEOWNERS at the merge base, so a pull request cannot remove its own rule', () => {
    const { cwd, base } = setup()
    const head = commit(cwd, { '.github/CODEOWNERS': '', Dockerfile: 'FROM x\n' })
    const result = run(cwd, base, head, false)
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('- Dockerfile')
  })

  it('counts a file moved out of an owner path', () => {
    const { cwd, base } = setup()
    git(cwd, 'mv', 'ops/a.sh', 'src/a.sh')
    git(cwd, 'commit', '-q', '-m', 'move')
    const result = run(cwd, base, git(cwd, 'rev-parse', 'HEAD'), false)
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('- ops/a.sh')
  })
})

describe('owner-path.yml', () => {
  it('runs from the default branch and again when a label changes', () => {
    expect(workflow).toMatch(/^ {2}pull_request_target:$/m)
    expect(workflow).toMatch(/types: \[[^\]]*\blabeled, unlabeled\]/)
    expect(workflow).not.toMatch(/^\s+ref:/m)
    expect(workflow).toContain("contains(github.event.pull_request.labels.*.name, 'owner-merge')")
    expect(workflow).toMatch(/^ {4}name: Owner path$/m)
  })

  it('never checks out or installs the code of the pull request', () => {
    expect(workflow).not.toContain('github.event.pull_request.head.ref')
    expect(workflow).not.toMatch(/ref: \$\{\{ github\.event\.pull_request\.head/)
    expect(workflow).toContain("install: 'false'")
    expect(workflow).not.toMatch(/^\s+(pull-requests|issues|contents): write/m)
  })
})
