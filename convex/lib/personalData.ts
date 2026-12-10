export type PiiCategory = 'identity' | 'contact' | 'content' | 'identifier' | 'sensitive'

export type Erasure = 'delete' | 'anonymize' | { retain: string }

export type InventoryEntry =
  { pii: false } | { pii: true; category: PiiCategory; retention: string; erasure: Erasure }

export type Inventory = Record<string, InventoryEntry>

export const PERSONAL_DATA = {
  'greetings.message': { pii: false },
} as const satisfies Inventory

export type InventoryProblems = { unclassified: string[]; stale: string[] }

export function inventoryProblems(
  fields: readonly string[],
  inventory: Inventory,
): InventoryProblems {
  const known = new Set(fields)
  return {
    unclassified: fields.filter((field) => !Object.hasOwn(inventory, field)),
    stale: Object.keys(inventory).filter((key) => !known.has(key)),
  }
}

export function incompleteEntries(inventory: Inventory): string[] {
  return Object.entries(inventory)
    .filter(
      ([, entry]) =>
        entry.pii &&
        (entry.retention.trim() === '' ||
          (typeof entry.erasure === 'object' && entry.erasure.retain.trim() === '')),
    )
    .map(([key]) => key)
}
