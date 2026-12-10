export type Rule = { pattern: RegExp; owners: string[] }

function globBody(glob: string): string {
  let out = ''
  let i = 0
  while (i < glob.length) {
    const rest = glob.slice(i)
    if (rest.startsWith('**/')) {
      out += '(?:.*/)?'
      i += 3
    } else if (rest === '/**') {
      out += '/.*'
      i += 3
    } else if (rest.startsWith('**')) {
      out += '.*'
      i += 2
    } else if (rest.startsWith('*')) {
      out += '[^/]*'
      i += 1
    } else if (rest.startsWith('?')) {
      out += '[^/]'
      i += 1
    } else {
      out += (rest[0] ?? '').replace(/[.+^${}()|[\]\\]/g, '\\$&')
      i += 1
    }
  }
  return out
}

export function compilePattern(pattern: string): RegExp {
  const directoryOnly = pattern.endsWith('/')
  const trimmed = pattern.replace(/^\//, '').replace(/\/$/, '')
  const anchored = pattern.startsWith('/') || trimmed.includes('/')
  const prefix = anchored ? '^' : '^(?:.*/)?'
  const suffix = directoryOnly ? '/.*$' : '(?:/.*)?$'
  return new RegExp(prefix + globBody(trimmed) + suffix)
}

export function parseCodeowners(text: string): Rule[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => {
      const [pattern = '', ...rest] = line.split(/\s+/)
      const hash = rest.findIndex((word) => word.startsWith('#'))
      return { pattern: compilePattern(pattern), owners: hash === -1 ? rest : rest.slice(0, hash) }
    })
}

export function ownersOf(rules: readonly Rule[], path: string): string[] {
  const match = rules.findLast((rule) => rule.pattern.test(path))
  return match ? match.owners : []
}

export function ownedPaths(codeowners: string, paths: readonly string[]): string[] {
  const rules = parseCodeowners(codeowners)
  return paths.filter((path) => ownersOf(rules, path).length > 0)
}
