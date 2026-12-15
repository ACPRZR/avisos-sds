/** Orden total de eventos: por `at` y, si empatan, por `id` (los relojes de las PCs difieren, plan §12). */
export function compareEvents(
  a: { at: string; id: string },
  b: { at: string; id: string }
): number {
  const diff = Date.parse(a.at) - Date.parse(b.at)
  if (diff !== 0) return diff
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}
