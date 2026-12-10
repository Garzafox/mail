import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

const root = resolve(__dirname, '..')
const workflowsDir = join(root, '.github/workflows')
const actionsDir = join(root, '.github/actions')
const canaryDir = join(__dirname, 'fixtures/workflow-canary')

const yamlFiles = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.yml'))

type Step = { uses?: string; with?: Record<string, unknown>; env?: Record<string, unknown> }
type Job = {
  uses?: string
  'timeout-minutes'?: unknown
  permissions?: unknown
  steps?: Step[]
}
type Workflow = { on?: unknown; permissions?: unknown; jobs?: Record<string, Job> }

const SHA_REF = /@[0-9a-f]{40}$/

const isPinned = (uses: string) =>
  uses.startsWith('./') || uses.startsWith('docker://') || SHA_REF.test(uses)

const stringPermission = (where: string, permissions: unknown): string[] =>
  typeof permissions === 'string' ? [`${where} permissions is "${permissions}"`] : []

const unpinnedUses = (job: string, uses: string | undefined): string[] =>
  uses !== undefined && !isPinned(uses) ? [`job ${job} uses ${uses} without a full SHA`] : []

const jobProblems = (name: string, job: Job): string[] => {
  const problems = [
    ...stringPermission(`job ${name}`, job.permissions),
    ...unpinnedUses(name, job.uses),
    ...(job.steps ?? []).flatMap((step) => unpinnedUses(name, step.uses)),
  ]
  if (job.uses === undefined && job['timeout-minutes'] === undefined) {
    problems.push(`job ${name} has no timeout-minutes`)
  }
  return problems
}

const topLevelProblems = (permissions: unknown): string[] => {
  if (typeof permissions !== 'object' || permissions === null) {
    return ['workflow has no explicit permissions', ...stringPermission('top-level', permissions)]
  }
  return Object.entries(permissions).some(
    ([scope, level]) => scope === 'contents' && level === 'read',
  )
    ? []
    : ['top-level permissions must set contents: read']
}

type ActionFile = { runs?: { steps?: Step[] } }

const isWorkflow = (value: unknown): value is Workflow =>
  typeof value === 'object' && value !== null

const isActionFile = (value: unknown): value is ActionFile =>
  typeof value === 'object' && value !== null

const parseWorkflow = (source: string): Workflow => {
  const parsed: unknown = parse(source)
  return isWorkflow(parsed) ? parsed : {}
}

const hardeningProblems = (source: string): string[] => {
  const workflow = parseWorkflow(source)
  return [
    ...topLevelProblems(workflow.permissions),
    ...Object.entries(workflow.jobs ?? {}).flatMap(([name, job]) => jobProblems(name, job)),
  ]
}

const triggers = (workflow: Workflow): string[] => {
  const on = workflow.on
  if (typeof on === 'string') return [on]
  if (Array.isArray(on)) return on.map(String)
  return typeof on === 'object' && on !== null ? Object.keys(on) : []
}

const actionProblems = (source: string): string[] => {
  const parsed: unknown = parse(source)
  const action: ActionFile = isActionFile(parsed) ? parsed : {}
  return (action.runs?.steps ?? [])
    .filter((step) => step.uses !== undefined && !isPinned(step.uses))
    .map((step) => `uses ${step.uses} without a full SHA`)
}

const allSteps = (workflow: Workflow): Step[] =>
  Object.values(workflow.jobs ?? {}).flatMap((job) => job.steps ?? [])

const headCheckouts = (workflow: Workflow): Step[] =>
  allSteps(workflow).filter(
    (step) =>
      step.uses?.startsWith('actions/checkout@') === true &&
      (step.with?.['ref'] !== undefined || step.with?.['repository'] !== undefined),
  )

const read = (path: string) => readFileSync(join(root, path), 'utf8')

describe('workflow hardening', () => {
  const workflows = yamlFiles(workflowsDir)

  it('finds the workflows', () => {
    expect(workflows.length).toBeGreaterThanOrEqual(4)
  })

  it.each(workflows)('%s pins actions, sets timeouts and sets least privilege', (file) => {
    expect(hardeningProblems(read(join('.github/workflows', file)))).toEqual([])
  })

  const actions = readdirSync(actionsDir)
    .map((name) => join(actionsDir, name, 'action.yml'))
    .filter((file) => existsSync(file))

  it.each(actions)('%s pins its actions', (file) => {
    expect(actionProblems(readFileSync(file, 'utf8'))).toEqual([])
  })

  it.each(['ci.yml', 'pr-evidence.yml', 'ai-review.yml'])('%s runs in the merge queue', (name) => {
    expect(triggers(parseWorkflow(read(`.github/workflows/${name}`)))).toContain('merge_group')
  })

  it('posts one coverage comment on a pull request from this repository', () => {
    const verify = parseWorkflow(read('.github/workflows/ci.yml')).jobs?.['verify']
    const body = JSON.stringify(verify)
    expect(body).toMatch(/"pull-requests":"write"/)
    expect(body).toContain('davelosert/vitest-coverage-report-action@')
    expect(body).toContain('github.event.pull_request.head.repo.full_name == github.repository')
    expect(read('vitest.config.ts')).toMatch(/reporter: \[[^\]]*'json'/)
  })

  it.each(workflows)('%s never checks out other code under pull_request_target', (file) => {
    const workflow = parseWorkflow(read(join('.github/workflows', file)))
    if (!triggers(workflow).includes('pull_request_target')) return
    expect(headCheckouts(workflow)).toEqual([])
  })

  describe('owner-path.yml', () => {
    const workflow = parseWorkflow(read('.github/workflows/owner-path.yml'))
    const source = read('.github/workflows/owner-path.yml')

    it('runs on pull_request_target and again when a label changes', () => {
      expect(triggers(workflow)).toEqual(['pull_request_target'])
      expect(source).toMatch(/types: \[[^\]]*\blabeled, unlabeled\]/)
    })

    it('runs code of the default branch only', () => {
      expect(headCheckouts(workflow)).toEqual([])
      expect(source).not.toMatch(/github\.event\.pull_request\.head\.(ref|repo)/)
    })

    it('does not install dependencies of the pull request', () => {
      const toolchain = allSteps(workflow).filter(
        (step) => step.uses === './.github/actions/toolchain',
      )
      expect(toolchain.map((step) => step.with?.['install'])).toEqual(['false'])
      expect(source).not.toMatch(/pnpm (install|i)\b|npm (ci|install)\b/)
    })

    it('has read-only permissions', () => {
      expect(workflow.permissions).toEqual({ contents: 'read' })
      expect(source).not.toMatch(/^\s+[\w-]+: write\s*$/m)
    })
  })

  describe('canary workflows', () => {
    const expected: Record<string, RegExp> = {
      'unpinned-action.yml': /without a full SHA/,
      'no-timeout.yml': /no timeout-minutes/,
      'no-permissions.yml': /no explicit permissions/,
      'write-all.yml': /write-all/,
    }

    it('has a canary for each rule', () => {
      expect(yamlFiles(canaryDir).sort()).toEqual(Object.keys(expected).sort())
    })

    it.each(Object.entries(expected))('%s fails the check', (file, pattern) => {
      const problems = hardeningProblems(readFileSync(join(canaryDir, file), 'utf8'))
      expect(problems.join('\n')).toMatch(pattern)
    })
  })
})
