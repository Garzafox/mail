export type Row = { id: string; text: string; status: string; control: string; proof: string }

export const STATUSES = ['met', 'gap', 'not applicable', 'to fill']

export function rowsOf(markdown: string): Row[] {
  return markdown
    .split('\n')
    .filter((line) => /^\| V\d/.test(line))
    .map((line) => {
      const [id = '', text = '', status = '', control = '', proof = ''] = line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim())
      return { id, text, status, control, proof }
    })
}

export function countsOf(rows: Row[]): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(STATUSES.map((s) => [s, 0]))
  for (const row of rows) counts[row.status] = (counts[row.status] ?? 0) + 1
  return counts
}

export function reportOf(rows: Row[]): string[] {
  const counts = countsOf(rows)
  return [
    ...Object.entries(counts).map(([status, n]) => `${status}: ${n}`),
    `total: ${rows.length}`,
  ]
}
