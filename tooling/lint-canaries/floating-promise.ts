export async function work(): Promise<void> {
  await Promise.resolve()
}

export function run(): void {
  work()
}
