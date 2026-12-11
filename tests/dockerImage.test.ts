import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ROOT } from './helpers.ts'

const dockerignore = readFileSync(`${ROOT}.dockerignore`, 'utf8').split('\n')
const dockerfile = readFileSync(`${ROOT}Dockerfile`, 'utf8')

function runtimeStage(text: string): string {
  const stages = text.split(/^FROM /m).slice(1)
  return stages.find((stage) => /\bAS runtime\b/.test(stage)) ?? ''
}

describe('the Docker image', () => {
  it('keeps source control data out of the build context', () => {
    expect(dockerignore).toContain('.git')
  })

  it('keeps secrets and local env files out of the build context', () => {
    expect(dockerignore).toEqual(expect.arrayContaining(['.env', '.env.*', 'secrets']))
  })

  it('copies only the build output into the runtime image', () => {
    const copies = runtimeStage(dockerfile)
      .split('\n')
      .filter((line) => line.startsWith('COPY '))
    expect(copies).toHaveLength(1)
    expect(copies[0]).toContain('/app/.output')
  })

  it('finds the runtime stage in a fixture and fails on a copy of the whole context', () => {
    const fixture = 'FROM node AS build\nRUN x\nFROM node AS runtime\nCOPY . .\n'
    expect(runtimeStage(fixture)).toContain('COPY . .')
    expect(runtimeStage('FROM node AS build\nCOPY . .\n')).toBe('')
  })
})
