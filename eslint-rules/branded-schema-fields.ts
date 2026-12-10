import type { Rule } from 'eslint'

export const BRANDED_FIELD_NAME = /email|token/i

type Listener<Key extends keyof Rule.RuleListener> = NonNullable<Rule.RuleListener[Key]>
type CallNode = Parameters<Listener<'CallExpression'>>[0]
type PropertyNode = Parameters<Listener<'Property'>>[0]
type AnyNode = CallNode['arguments'][number] | PropertyNode['value']

function validatorMethod(node: AnyNode): { method: string; call: CallNode['arguments'] } | null {
  if (node.type !== 'CallExpression') return null
  const { callee } = node
  if (callee.type !== 'MemberExpression') return null
  if (callee.object.type !== 'Identifier' || callee.object.name !== 'v') return null
  if (callee.property.type !== 'Identifier') return null
  return { method: callee.property.name, call: node.arguments }
}

export function isRawStringValidator(node: AnyNode): boolean {
  const found = validatorMethod(node)
  if (found === null) return false
  if (found.method === 'string') return true
  if (found.method !== 'array' && found.method !== 'optional') return false
  const [inner] = found.call
  return inner !== undefined && isRawStringValidator(inner)
}

function keyName(node: PropertyNode): string | undefined {
  const { key } = node
  if (key.type === 'Identifier' && !node.computed) return key.name
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value
  return undefined
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      raw: 'A field named like email or token needs a brand validator. Use vEmail, vSessionToken or brandedString("<Name>"). See convex/lib/brand.ts.',
    },
  },
  create(context) {
    return {
      Property(node) {
        const name = keyName(node)
        if (name === undefined || !BRANDED_FIELD_NAME.test(name)) return
        if (isRawStringValidator(node.value)) {
          context.report({ node: node.value, messageId: 'raw' })
        }
      },
    }
  },
}

export default rule
