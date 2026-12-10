import type { GenericValidator } from 'convex/values'

export type TableValidators = Record<string, { validator: GenericValidator }>

function leaves(path: string, validator: GenericValidator, out: Set<string>): void {
  if (validator.kind === 'object') {
    for (const [name, field] of Object.entries(validator.fields)) {
      leaves(path ? `${path}.${name}` : name, field, out)
    }
  } else if (validator.kind === 'array') {
    leaves(`${path}[]`, validator.element, out)
  } else if (validator.kind === 'record') {
    leaves(`${path}{}`, validator.value, out)
  } else if (validator.kind === 'union') {
    for (const member of validator.members) leaves(path, member, out)
  } else if (path) {
    out.add(path)
  }
}

export function schemaFields(tables: TableValidators): string[] {
  const out = new Set<string>()
  for (const [table, definition] of Object.entries(tables)) {
    const fields = new Set<string>()
    leaves('', definition.validator, fields)
    for (const field of fields) out.add(`${table}.${field}`)
  }
  return [...out].sort()
}
