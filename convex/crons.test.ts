import { describe, expect, it } from 'vitest'
import crons from './crons'

describe('crons', () => {
  it('runs the reconcile, the webhook log prune and the trash cleanup and the orphan upload cleanup each day', () => {
    expect(Object.keys(crons.crons).sort()).toEqual([
      'delete orphan uploads',
      'empty old trash',
      'prune webhook log',
      'reconcile received mail',
    ])
    for (const job of Object.values(crons.crons)) {
      expect(job.schedule.type).toBe('daily')
    }
  })
})
