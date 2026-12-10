import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { ownedPaths } from './codeowners.ts'

export const LABEL = 'owner-merge'

export type Verdict = { pass: boolean; lines: string[] }

export function judge(owned: readonly string[], hasLabel: boolean): Verdict {
  if (owned.length === 0) return { pass: true, lines: ['No owner path changed.'] }
  const files = owned.map((path) => `- ${path}`)
  if (hasLabel)
    return {
      pass: true,
      lines: [`The label \`${LABEL}\` is present. The owner merges. Owner paths:`, ...files],
    }
  return {
    pass: false,
    lines: [
      `This pull request changes owner paths of .github/CODEOWNERS without the label \`${LABEL}\`:`,
      ...files,
      `Add the label \`${LABEL}\` to the pull request. The check runs again. The owner merges the pull request.`,
    ],
  }
}

function git(...args: string[]): string {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

export function changedOwnerPaths(baseSha: string, headSha: string): string[] {
  const mergeBase = git('merge-base', baseSha, headSha).trim()
  const codeowners = git('show', `${mergeBase}:.github/CODEOWNERS`)
  const changed = git('diff', '--name-only', '--no-renames', '-z', mergeBase, headSha)
    .split('\0')
    .filter((path) => path !== '')
  return ownedPaths(codeowners, changed)
}

function main(): void {
  const baseSha = process.env['BASE_SHA']
  const headSha = process.env['HEAD_SHA']
  if (!baseSha || !headSha) throw new Error('Set BASE_SHA and HEAD_SHA.')
  const owned = changedOwnerPaths(baseSha, headSha)
  const verdict = judge(owned, process.env['OWNER_MERGE'] === 'true')
  console.log(verdict.lines.join('\n'))
  if (!verdict.pass) {
    console.error(
      `::error title=Owner path::Add the label ${LABEL}. Owner paths changed: ${owned.join(', ')}`,
    )
    process.exit(1)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
