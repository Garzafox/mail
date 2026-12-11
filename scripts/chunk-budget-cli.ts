import { check, readChunks } from './chunk-budget.ts'

const result = check(readChunks('.output/public/assets'))
console.log(result.lines.join('\n'))
if (!result.ok) {
  console.error('A chunk is over its budget. See docs/adr/0026-react-aria-components-spike.md.')
  process.exit(1)
}
