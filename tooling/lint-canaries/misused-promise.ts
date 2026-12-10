export function run(items: string[]): void {
  items.forEach(async (item) => {
    await Promise.resolve(item)
  })
}
