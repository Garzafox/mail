import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'

const root = resolve(__dirname, '..')
const hook = join(root, '.claude/hooks/guard-main.py')

const SAFE_PATH = '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin'

const settingsSchema = z.object({
  hooks: z.object({
    PreToolUse: z.array(
      z.object({ matcher: z.string(), hooks: z.array(z.object({ command: z.string() })) }),
    ),
  }),
})

let tmp = ''
let repo = ''
let feature = ''
let stagingTree = ''

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd,
    stdio: 'pipe',
  })

function runHook(event: Record<string, unknown>) {
  const env = { PATH: SAFE_PATH, HOME: tmp, CLAUDE_PROJECT_DIR: repo }
  const done = spawnSync('python3', [hook], { input: JSON.stringify(event), encoding: 'utf8', env })
  expect([0, 2]).toContain(done.status)
  return done.status === 2
}

const blocked = (command: string, cwd = repo) => runHook({ tool_input: { command }, cwd })
const editBlocked = (tool: string, file: string) =>
  runHook({ tool_name: tool, tool_input: { file_path: file }, cwd: repo })

beforeAll(() => {
  tmp = realpathSync(mkdtempSync(join(tmpdir(), 'guard-main-')))
  repo = join(tmp, 'repo')
  feature = join(tmp, 'feature')
  stagingTree = join(tmp, 'staging')
  mkdirSync(repo)
  git(repo, 'init', '-q', '-b', 'main')
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'first')
  git(repo, 'worktree', 'add', '-q', feature, '-b', 'feature')
  git(repo, 'worktree', 'add', '-q', stagingTree, '-b', 'staging')
})

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true })
})

describe('guard-main hook', () => {
  it('is registered as a PreToolUse hook for shell and edit tools', () => {
    const settings = settingsSchema.parse(
      JSON.parse(readFileSync(join(root, '.claude/settings.json'), 'utf8')),
    )
    const entry = settings.hooks.PreToolUse[0]
    expect(entry?.matcher).toBe('Bash|Edit|Write|MultiEdit|NotebookEdit')
    expect(entry?.hooks[0]?.command).toContain('.claude/hooks/guard-main.py')
  })

  it.each([
    'git commit -m x',
    "git add a.txt && git commit -q -F - -- a.txt <<'EOF'\nmessage\nEOF",
    'git push',
    'git push origin main',
    'git push -u origin main',
    'git push origin HEAD',
    'git push origin feature:main',
    'git push origin feature:staging',
    'git push origin feature:production',
    'git push origin +refs/heads/main',
    'git push --force origin HEAD:refs/heads/main',
    'git push origin --delete main',
    'git push --all origin',
    'FOO=1 git push origin main',
    'git status\ngit push origin main',
  ])('blocks %j on main', (command) => {
    expect(blocked(command)).toBe(true)
  })

  it('blocks a commit on the staging branch', () => {
    expect(blocked('git commit -m x', stagingTree)).toBe(true)
  })

  it('blocks main from a feature worktree', () => {
    expect(blocked('git push origin HEAD:main', feature)).toBe(true)
    expect(blocked(`cd ${repo} && git commit -m x`, feature)).toBe(true)
  })

  it.each(['Edit', 'Write', 'MultiEdit'])('blocks the %s tool on main', (tool) => {
    expect(editBlocked(tool, join(repo, 'a.txt'))).toBe(true)
  })

  it('blocks a Write of a new file in a new folder on main', () => {
    expect(editBlocked('Write', join(repo, 'new-dir', 'b.txt'))).toBe(true)
  })

  it('allows edits off main', () => {
    expect(editBlocked('Edit', join(feature, 'a.txt'))).toBe(false)
    expect(editBlocked('Write', join(tmp, 'scratch.txt'))).toBe(false)
  })

  it.each([
    'git commit -m x',
    'git push',
    'git push -u origin feature',
    'git push origin HEAD',
    'git push --force-with-lease origin feature 2>&1 | tail -3',
    'git status && git log --oneline -3',
    'git pull origin main',
    'git fetch origin main',
    'git stash push -m main',
    "echo 'git push origin main'",
    "gh pr create --title 'commit and push to main'",
    "git add a.txt && true <<'EOF'\ngit push origin main\nEOF",
  ])('allows %j on a feature branch', (command) => {
    expect(blocked(command, feature)).toBe(false)
  })
})
