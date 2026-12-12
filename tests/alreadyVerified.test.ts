import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const root = resolve(__dirname, '..')
const script = join(root, '.github/scripts/already-verified.sh')
const PATH_SAFE = '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: PATH_SAFE,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t',
    },
  }).trim()

type Gh = { pulls?: string; runs?: string; fail?: boolean }

function fakeGh(dir: string, gh: Gh): string {
  const bin = join(dir, 'bin')
  execFileSync('mkdir', ['-p', bin])
  const file = join(bin, 'gh')
  writeFileSync(
    file,
    `#!/usr/bin/env bash
${gh.fail ? 'exit 1' : ''}
case "$2" in
  *"/pulls") echo "${gh.pulls ?? ''}" ;;
  *"/actions/runs"*) echo "${gh.runs ?? '0'}" ;;
esac
`,
  )
  chmodSync(file, 0o755)
  return bin
}

function run(cwd: string, gh: Gh, commit = 'HEAD'): string {
  const bin = fakeGh(cwd, gh)
  const out = join(cwd, 'gh-output')
  writeFileSync(out, '')
  execFileSync('bash', [script], {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: `${bin}:${PATH_SAFE}`,
      GITHUB_REPOSITORY: 'o/r',
      GITHUB_OUTPUT: out,
      COMMIT: commit,
    },
  })
  return readFileSync(out, 'utf8').trim()
}

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'already-verified-'))
  dirs.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  writeFileSync(join(dir, 'a.txt'), 'a')
  git(dir, 'add', '.')
  git(dir, 'commit', '-q', '-m', 'base')
  return dir
}

function squashOf(dir: string, content: string): { head: string; squash: string } {
  git(dir, 'checkout', '-q', '-b', 'feature')
  writeFileSync(join(dir, 'b.txt'), content)
  git(dir, 'add', '.')
  git(dir, 'commit', '-q', '-m', 'feature')
  const head = git(dir, 'rev-parse', 'HEAD')
  git(dir, 'checkout', '-q', 'main')
  git(dir, 'merge', '--squash', 'feature')
  git(dir, 'commit', '-q', '-m', 'squash')
  return { head, squash: git(dir, 'rev-parse', 'HEAD') }
}

describe('already-verified.sh', () => {
  it('skips a squash commit with the tree of a green PR head', () => {
    const dir = repo()
    const { head } = squashOf(dir, 'b')
    expect(run(dir, { pulls: head, runs: '1' })).toBe('skip=true')
  })

  it('runs the checks when the PR head has no green run', () => {
    const dir = repo()
    const { head } = squashOf(dir, 'b')
    expect(run(dir, { pulls: head, runs: '0' })).toBe('skip=false')
  })

  it('runs the checks when the tree differs from the PR head', () => {
    const dir = repo()
    const { head } = squashOf(dir, 'b')
    writeFileSync(join(dir, 'c.txt'), 'c')
    git(dir, 'add', '.')
    git(dir, 'commit', '-q', '-m', 'more')
    expect(run(dir, { pulls: head, runs: '1' })).toBe('skip=false')
  })

  it('runs the checks when no merged pull request matches', () => {
    const dir = repo()
    squashOf(dir, 'b')
    expect(run(dir, { pulls: '', runs: '1' })).toBe('skip=false')
  })

  it('runs the checks when the GitHub API fails', () => {
    const dir = repo()
    squashOf(dir, 'b')
    expect(run(dir, { fail: true })).toBe('skip=false')
  })

  it('skips a merge commit with the tree of a green PR head', () => {
    const dir = repo()
    git(dir, 'checkout', '-q', '-b', 'feature')
    writeFileSync(join(dir, 'b.txt'), 'b')
    git(dir, 'add', '.')
    git(dir, 'commit', '-q', '-m', 'feature')
    git(dir, 'checkout', '-q', 'main')
    git(dir, 'merge', '--no-ff', '-q', '-m', 'merge', 'feature')
    expect(run(dir, { runs: '1' })).toBe('skip=true')
  })
})

describe('main-red job in ci.yml', () => {
  const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8')
  const job = ci.slice(ci.indexOf('  main-red:'))

  it('watches every blocking job and can write issues', () => {
    expect(job).toContain('issues: write')
    expect(job).toContain("github.event_name == 'push'")
    expect(job).toContain('needs: [verify, e2e, e2e-flow, secrets, semgrep]')
  })
})
