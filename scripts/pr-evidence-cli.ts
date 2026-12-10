import { execFileSync } from 'node:child_process'
import {
  evidenceGate,
  fromBodyFile,
  parsePullRequestApi,
  type PullRequest,
} from './pr-evidence-gate.ts'

function gh(args: string[]): string {
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function readPullRequest(number: string): PullRequest {
  const pr = parsePullRequestApi(JSON.parse(gh(['api', `repos/{owner}/{repo}/pulls/${number}`])))
  const files = gh([
    'api',
    '--paginate',
    `repos/{owner}/{repo}/pulls/${number}/files`,
    '--jq',
    '.[].filename',
  ])
  return { author: pr.user.login, body: pr.body ?? '', files: files.split('\n').filter(Boolean) }
}

const args = process.argv.slice(2)
const first = args[0] ?? ''
const pr = /^\d+$/.test(first) ? readPullRequest(first) : fromBodyFile(args)
const out = evidenceGate(pr)
console.log(out.message)
process.exit(out.pass ? 0 : 1)
