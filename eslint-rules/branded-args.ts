import type { Rule } from 'eslint'
import { BRANDED_FIELD_NAME, isRawStringValidator } from './branded-schema-fields.ts'

const ID_NAME = /^id$|Ids?$/

type Listener<Key extends keyof Rule.RuleListener> = NonNullable<Rule.RuleListener[Key]>
type PropertyNode = Parameters<Listener<'Property'>>[0]

function keyName(node: Pick<PropertyNode, 'key' | 'computed'>): string | undefined {
  const { key } = node
  if (key.type === 'Identifier' && !node.computed) return key.name
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value
  return undefined
}

function isBrandedArgName(name: string): boolean {
  return BRANDED_FIELD_NAME.test(name) || ID_NAME.test(name)
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      raw: "A Convex function argument named like an id, email or token needs a brand validator. Use brandedString('<Name>'), vEmail or v.id('<table>'). See convex/lib/brand.ts.",
    },
  },
  create(context) {
    function insideArgs(node: PropertyNode): boolean {
      return context.sourceCode
        .getAncestors(node)
        .some((ancestor) => ancestor.type === 'Property' && keyName(ancestor) === 'args')
    }
    return {
      Property(node) {
        const name = keyName(node)
        if (name === undefined || !isBrandedArgName(name)) return
        if (!isRawStringValidator(node.value)) return
        if (insideArgs(node)) context.report({ node: node.value, messageId: 'raw' })
      },
    }
  },
}

export default rule
