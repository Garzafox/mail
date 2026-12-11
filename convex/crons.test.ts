import { describe, expect, it } from 'vitest'
import crons from './crons'

describe('crons', () => {
  it('runs the reconcile and the webhook log prune each day', () => {
    expect(Object.keys(crons.crons).sort()).toEqual([
      'prune webhook log',
      'reconcile received mail',
    ])
    for (const job of Object.values(crons.crons)) {
      expect(job.schedule.type).toBe('daily')
    }
  })
})
