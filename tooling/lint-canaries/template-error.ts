export function fail(id: string): never {
  throw new Error(`Missing ${id}`)
}
