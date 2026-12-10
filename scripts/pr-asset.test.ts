import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { assetName, assetRef, markdownFor, MAX_BYTES, refuse, repoOf, upload } from './pr-asset.ts'

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()

function workRepo(branch: string) {
  const root = mkdtempSync(join(tmpdir(), 'pr-asset-'))
  const bare = join(root, 'github.com', 'owner', 'repo.git')
  const work = join(root, 'work')
  mkdirSync(bare, { recursive: true })
  execFileSync('git', ['init', '--bare', '--quiet', bare])
  execFileSync('git', ['init', '--quiet', work])
  git(work, 'config', 'user.email', 'dev@example.com')
  git(work, 'config', 'user.name', 'Dev')
  git(work, 'checkout', '-q', '-b', branch)
  git(work, 'commit', '-q', '--allow-empty', '-m', 'init')
  git(work, 'remote', 'add', 'origin', bare)
  return { work, bare }
}

describe('assetRef', () => {
  it('names a ref from the last part of the branch', () => {
    expect(assetRef('feat/49-pr-evidence')).toBe('refs/pr-assets/49-pr-evidence')
    expect(assetRef('fix/a b?c')).toBe('refs/pr-assets/a-b-c')
  })

  it('refuses a branch without a usable name', () => {
    expect(() => assetRef('feat/..')).toThrow('Cannot name an asset ref')
    expect(() => assetRef('')).toThrow('Check out a work branch first')
  })
})

describe('repoOf', () => {
  it('reads the repository from an https or ssh remote', () => {
    expect(repoOf('https://github.com/owner/repo.git\n')).toBe('owner/repo')
    expect(repoOf('git@github.com:owner/repo.git')).toBe('owner/repo')
    expect(repoOf('https://github.com/owner/repo')).toBe('owner/repo')
  })

  it('refuses a remote that is not on GitHub', () => {
    expect(() => repoOf('https://example.com/owner/repo.git')).toThrow('not a GitHub repository')
  })
})

describe('assetName and markdownFor', () => {
  it('replaces unsafe characters in the file name', () => {
    expect(assetName('/tmp/my shot (1).png')).toBe('my-shot-1-.png')
  })

  it('builds a raw image link for a commit', () => {
    expect(markdownFor('owner/repo', 'abc123', 'after.png')).toBe(
      '![after](https://github.com/owner/repo/blob/abc123/after.png?raw=true)',
    )
  })
})

describe('refuse', () => {
  it('accepts an image of a supported format below the limit', () => {
    expect(refuse('a.PNG', 10)).toBeNull()
    expect(refuse('a.gif', MAX_BYTES)).toBeNull()
  })

  it('refuses a format that GitHub does not render', () => {
    expect(refuse('a.mp4', 10)).toContain('not an image GitHub renders')
  })

  it('refuses a file above 2 MB', () => {
    expect(refuse('a.png', MAX_BYTES + 1)).toContain('The limit is 2 MB')
  })
})

describe('upload', () => {
  it('pushes the files to an asset ref and returns Markdown lines', () => {
    const { work, bare } = workRepo('feat/7-demo')
    const file = join(work, 'shot one.png')
    writeFileSync(file, 'png-bytes')
    const [line] = upload([file], work)
    const commit = git(bare, 'rev-parse', 'refs/pr-assets/7-demo')
    expect(line).toBe(
      `![shot-one](https://github.com/owner/repo/blob/${commit}/shot-one.png?raw=true)`,
    )
    expect(git(bare, 'ls-tree', '--name-only', commit)).toBe('shot-one.png')
  })

  it('adds a commit on top of an earlier upload', () => {
    const { work, bare } = workRepo('feat/8-again')
    const file = join(work, 'a.png')
    writeFileSync(file, 'one')
    upload([file], work)
    const first = git(bare, 'rev-parse', 'refs/pr-assets/8-again')
    writeFileSync(file, 'two')
    upload([file], work)
    expect(git(bare, 'rev-parse', 'refs/pr-assets/8-again^')).toBe(first)
  })

  it('refuses a bad file before it touches the remote', () => {
    const { work, bare } = workRepo('feat/9-bad')
    const file = join(work, 'clip.mp4')
    writeFileSync(file, 'video')
    expect(() => upload([file], work)).toThrow('not an image GitHub renders')
    expect(git(bare, 'for-each-ref')).toBe('')
  })

  it('refuses two files with the same name', () => {
    const { work } = workRepo('feat/10-dup')
    writeFileSync(join(work, 'a.png'), 'x')
    mkdirSync(join(work, 'sub'))
    writeFileSync(join(work, 'sub', 'a.png'), 'y')
    expect(() => upload([join(work, 'a.png'), join(work, 'sub', 'a.png')], work)).toThrow(
      'Two files have the same name.',
    )
  })
})
