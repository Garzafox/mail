export function cssClass(
  styles: Readonly<Record<string, string | undefined>>,
  name: string,
): string {
  const value = styles[name]
  if (value === undefined) throw new Error('css-class-missing', { cause: name })
  return value
}
