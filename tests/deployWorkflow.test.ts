import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { ROOT } from './helpers.ts'

type Step = { id?: string; name?: string; if?: string; uses?: string; run?: string }
type Job = {
  if?: string
  uses?: string
  environment?: { name?: string }
  concurrency?: { group?: string; 'cancel-in-progress'?: boolean }
  permissions?: Record<string, string>
  steps?: Step[]
  with?: Record<string, unknown>
  secrets?: unknown
}
type Workflow = { on?: Record<string, unknown>; jobs?: Record<string, Job> }

function isWorkflow(value: unknown): value is Workflow {
  return typeof value === 'object' && value !== null
}

function load(name: string): { source: string; workflow: Workflow } {
  const source = readFileSync(join(ROOT, '.github/workflows', name), 'utf8')
  const parsed: unknown = parse(source)
  return { source, workflow: isWorkflow(parsed) ? parsed : {} }
}

const deploy = load('deploy.yml')
const job = deploy.workflow.jobs?.['deploy'] ?? {}
const steps = job.steps ?? []
const preflightIndex = steps.findIndex((step) => step.id === 'preflight')

describe('deploy.yml', () => {
  it('runs only as a called workflow', () => {
    expect(Object.keys(deploy.workflow.on ?? {})).toEqual(['workflow_call'])
  })

  it('runs in the GitHub Environment of the input, one run at a time', () => {
    expect(job.environment?.name).toBe('${{ inputs.environment }}')
    expect(job.concurrency).toEqual({
      group: 'deploy-${{ inputs.environment }}',
      'cancel-in-progress': false,
    })
  })

  it('asks only for read access to the code and write access to packages', () => {
    expect(job.permissions).toEqual({ contents: 'read', packages: 'write' })
  })

  it('reads no secret but SOPS_AGE_KEY of the environment', () => {
    const names = [...deploy.source.matchAll(/secrets\.(\w+)/g)].map((m) => m[1])
    expect(new Set(names)).toEqual(new Set(['SOPS_AGE_KEY']))
  })

  it('runs the preflight before any build, any secret value and any deploy', () => {
    expect(preflightIndex).toBeGreaterThan(0)
    for (const step of steps.slice(preflightIndex + 1)) {
      expect(step.if ?? '', step.name ?? step.uses).toContain(
        "steps.preflight.outputs.ready == 'true'",
      )
    }
  })

  it('deploys only a commit of main', () => {
    const before = steps.slice(0, preflightIndex).map((step) => step.run ?? '')
    expect(before.join('\n')).toContain('git merge-base --is-ancestor "$DEPLOY_SHA" origin/main')
  })

  it('checks the Convex config by name only, before any build and any deploy', () => {
    const check = steps.findIndex((step) => step.name === 'Check the Convex config')
    const build = steps.findIndex((step) => step.id === 'build')
    const convexDeploy = steps.findIndex((step) => step.run?.includes('convex deploy'))
    const release = steps.findIndex((step) => step.run?.includes('release.sh'))
    expect(check).toBeGreaterThan(preflightIndex)
    for (const later of [build, convexDeploy, release]) expect(check).toBeLessThan(later)
    expect(steps[check]?.if).toBe("steps.preflight.outputs.ready == 'true'")
    const run = steps[check]?.run ?? ''
    expect(run).toContain('convex env list --names-only | pnpm run --silent convex:config-check')
    expect(run).not.toContain('--include-values')
  })

  it('runs the release script, then ends with the smoke check of the environment', () => {
    expect(steps.at(-2)?.run).toContain('bash .github/scripts/release.sh')
    expect(steps.at(-1)?.run).toContain('pnpm run --silent smoke:check')
    expect(steps.at(-1)?.run).toContain('--env "$DEPLOY_ENV"')
  })
})

describe('promote workflows', () => {
  it.each(['promote-staging.yml', 'promote-production.yml'])(
    '%s gives the called deploy workflow the secrets of its environment',
    (name) => {
      const { workflow } = load(name)
      const callers = Object.values(workflow.jobs ?? {}).filter(
        (candidate) => candidate.uses === './.github/workflows/deploy.yml',
      )
      expect(callers.length).toBeGreaterThan(0)
      for (const caller of callers) {
        expect(caller.secrets).toBe('inherit')
      }
    },
  )

  it('promotes main to staging after CI passes on a push', () => {
    const { workflow } = load('promote-staging.yml')
    expect(workflow.on?.['workflow_run']).toEqual({
      workflows: ['CI'],
      types: ['completed'],
      branches: ['main'],
    })
    const staging = workflow.jobs?.['deploy'] ?? {}
    expect(staging.if).toContain("github.event.workflow_run.conclusion == 'success'")
    expect(staging.if).toContain("github.event.workflow_run.event == 'push'")
    expect(staging.uses).toBe('./.github/workflows/deploy.yml')
    expect(staging.with?.['environment']).toBe('staging')
  })

  it('promotes to production only by hand, from main', () => {
    const { workflow } = load('promote-production.yml')
    expect(Object.keys(workflow.on ?? {})).toEqual(['workflow_dispatch'])
    expect(workflow.jobs?.['resolve']?.if).toBe("github.ref == 'refs/heads/main'")
    const production = workflow.jobs?.['deploy'] ?? {}
    expect(production.uses).toBe('./.github/workflows/deploy.yml')
    expect(production.with?.['environment']).toBe('production')
  })
})
