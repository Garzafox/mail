import type { Rule } from 'eslint'
import { relative, sep } from 'node:path'

const REASON_MIN_LENGTH = 10

const NO_REASON_NEEDED = [
  /^\/\s*<(reference|amd-module)\b/,
  /^\s*eslint-enable\b/,
  /^\s*(@vitest-environment|@jsxImportSource)\b/,
  /^\s*(prettier-ignore|v8 ignore)\b/,
  /^\s*[#@]__(PURE|NO_SIDE_EFFECTS)__\s*$/,
]

const ESLINT_DISABLE = /^\s*eslint-disable(?:-next-line|-line)?\b(.*)$/s
const TS_EXPECT_ERROR = /^\s*(?:\/\s*)?@ts-expect-error\b(.*)$/s
const SELF_RULE = 'project/no-comments'

type Comment = { value: string; type: string; loc?: Rule.Node['loc'] }

function hasReason(rest: string): boolean {
  return rest.replace(/^[\s:-]+/, '').trim().length >= REASON_MIN_LENGTH
}

function isAllowedDirective(value: string): boolean {
  if (NO_REASON_NEEDED.some((pattern) => pattern.test(value))) return true
  const disable = ESLINT_DISABLE.exec(value)
  if (disable) {
    const [directive = '', reason] = (disable[1] ?? '').split(/\s--\s/)
    return !directive.includes(SELF_RULE) && reason !== undefined && hasReason(reason)
  }
  const expectError = TS_EXPECT_ERROR.exec(value)
  return expectError !== null && hasReason(expectError[1] ?? '')
}

export function disallowedComments(comments: readonly Comment[]): Comment[] {
  return comments.filter(
    (comment) => comment.type !== 'Shebang' && !isAllowedDirective(comment.value),
  )
}

function readBaseline(options: unknown): Record<string, number> {
  if (typeof options !== 'object' || options === null || !('baseline' in options)) return {}
  const raw: unknown = options.baseline
  if (typeof raw !== 'object' || raw === null) return {}
  return Object.fromEntries(
    Object.entries(raw).filter((entry): entry is [string, number] => typeof entry[1] === 'number'),
  )
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [
      {
        type: 'object',
        properties: { baseline: { type: 'object', additionalProperties: { type: 'integer' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      banned:
        'No code comments. Put a decision in an ADR under docs/adr/. This file has {{count}} comments and its baseline allows {{allowed}}.',
    },
  },
  create(context) {
    const baseline = readBaseline(context.options[0])
    const key = relative(context.cwd, context.filename).split(sep).join('/')
    const allowed = baseline[key] ?? 0
    return {
      'Program:exit'() {
        const found = disallowedComments(context.sourceCode.getAllComments())
        for (const comment of found.slice(allowed)) {
          context.report({
            ...(comment.loc ? { loc: comment.loc } : { loc: { line: 1, column: 0 } }),
            messageId: 'banned',
            data: { count: String(found.length), allowed: String(allowed) },
          })
        }
      },
    }
  },
}

export default rule
