import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { EvidenceError } from './evidence-error.ts'

const FORMATS = ['.png', '.jpg', '.jpeg', '.webp', '.gif']

export const MAX_BYTES = 2 * 1024 * 1024

export function assetRef(branch: string): string {
  const name = (branch.split('/').pop() ?? '')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
  if (!name)
    throw new EvidenceError(
      `Cannot name an asset ref for the branch "${branch}". Check out a work branch first.`,
    )
  return `refs/pr-assets/${name}`
}

export function repoOf(remoteUrl: string): string {
  const repo = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(remoteUrl)?.[1]
  if (!repo) throw new EvidenceError(`origin is not a GitHub repository: ${remoteUrl.trim()}`)
  return repo
}

export function assetName(file: string): string {
  return basename(file).replace(/[^\w.-]+/g, '-')
}

export function refuse(file: string, bytes: number): string | null {
  if (!FORMATS.includes(extname(file).toLowerCase()))
    return `${file}: not an image GitHub renders (${FORMATS.join(', ')}).`
  if (bytes > MAX_BYTES)
    return `${file}: ${(bytes / 1024 / 1024).toFixed(1)} MB. The limit is 2 MB: capture the viewport, not the full page.`
  return null
}

export function markdownFor(repo: string, commit: string, name: string): string {
  return `![${name.replace(/\.\w+$/, '')}](https://github.com/${repo}/blob/${commit}/${name}?raw=true)`
}

const gitIn = (cwd: string | undefined) => (args: string[], input?: string) =>
  execFileSync('git', args, { encoding: 'utf8', input, cwd }).trim()

function tipOf(git: ReturnType<typeof gitIn>, ref: string): string | null {
  const tip = git(['ls-remote', 'origin', ref]).split(/\s/)[0]
  if (!tip) return null
  git(['fetch', '--quiet', 'origin', ref])
  return tip
}

export function upload(files: string[], cwd?: string): string[] {
  const git = gitIn(cwd)
  const names = files.map(assetName)
  const problems = files
    .map((file) => refuse(file, statSync(file).size))
    .filter((problem) => problem !== null)
  if (new Set(names).size !== names.length) problems.push('Two files have the same name.')
  if (problems.length > 0) throw new EvidenceError(problems.join('\n'))

  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'])
  const ref = assetRef(branch)
  const repo = repoOf(git(['remote', 'get-url', 'origin']))
  const entries = files.map(
    (file, i) => `100644 blob ${git(['hash-object', '-w', file])}\t${names[i]}`,
  )
  const tree = git(['mktree'], `${entries.join('\n')}\n`)
  const parent = tipOf(git, ref)
  const commit = git([
    'commit-tree',
    tree,
    ...(parent ? ['-p', parent] : []),
    '-m',
    `PR evidence for ${branch} (assets only, never merged)`,
  ])
  git(['push', '--quiet', 'origin', `${commit}:${ref}`])
  return names.map((name) => markdownFor(repo, commit, name))
}
