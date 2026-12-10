import { defineTable } from 'convex/server'
import { v } from 'convex/values'
import { describe, expect, it } from 'vitest'
import {
  incompleteEntries,
  inventoryProblems,
  PERSONAL_DATA,
  type Inventory,
} from '../convex/lib/personalData'
import { schemaFields } from '../convex/lib/schemaFields'
import schema from '../convex/schema'

const none = { unclassified: [], stale: [] }

describe('the personal data inventory (convex/lib/personalData.ts)', () => {
  it('classifies each field of convex/schema.ts and names no other field', () => {
    expect(inventoryProblems(schemaFields(schema.tables), PERSONAL_DATA)).toEqual(none)
  })

  it('gives each personal field a retention and an erasure reason', () => {
    const inventory: Inventory = PERSONAL_DATA
    expect(incompleteEntries(inventory)).toEqual([])
  })
})

describe('canary: the inventory check can fail', () => {
  const tables = {
    people: defineTable({
      email: v.string(),
      address: v.object({ city: v.string(), tags: v.array(v.string()) }),
      notes: v.record(v.string(), v.string()),
      status: v.union(v.literal('on'), v.literal('off')),
      manager: v.optional(v.id('people')),
    }),
  }
  const fields = schemaFields(tables)
  const nothing = { pii: false } as const
  const complete: Inventory = {
    'people.email': { pii: true, category: 'contact', retention: '1 year', erasure: 'delete' },
    'people.address.city': nothing,
    'people.address.tags[]': nothing,
    'people.notes{}': nothing,
    'people.status': nothing,
    'people.manager': nothing,
  }

  it('lists nested, array, record, union and optional fields', () => {
    expect(fields).toEqual(Object.keys(complete).sort())
  })

  it('passes a complete inventory', () => {
    expect(inventoryProblems(fields, complete)).toEqual(none)
  })

  it('fails when a schema field is missing from the inventory', () => {
    const { 'people.email': _removed, ...rest } = complete
    expect(inventoryProblems(fields, rest)).toEqual({
      unclassified: ['people.email'],
      stale: [],
    })
  })

  it('fails when the inventory names a field that no longer exists', () => {
    const withStale: Inventory = { ...complete, 'people.phone': nothing }
    expect(inventoryProblems(fields, withStale)).toEqual({
      unclassified: [],
      stale: ['people.phone'],
    })
  })

  it('fails when a personal field has no retention or no erasure reason', () => {
    const personal = { pii: true, category: 'contact', retention: '1 year' } as const
    const bad: Inventory = {
      a: { ...personal, retention: ' ', erasure: 'delete' },
      b: { ...personal, erasure: { retain: '' } },
      c: { ...personal, erasure: { retain: 'tax law, 5 years' } },
      d: { ...personal, erasure: 'anonymize' },
      e: nothing,
    }
    expect(incompleteEntries(bad)).toEqual(['a', 'b'])
  })

  it('handles a table with a top-level union', () => {
    const union = {
      events: defineTable(v.union(v.object({ a: v.string() }), v.object({ b: v.string() }))),
    }
    expect(schemaFields(union)).toEqual(['events.a', 'events.b'])
  })
})
