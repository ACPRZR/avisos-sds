/** Identificadores (T013). Sin Node ni Electron: usa la Web Crypto API, disponible en ambos lados. */

/** UUID v4 para eventos. */
export function newId(): string {
  return globalThis.crypto.randomUUID()
}

/** Id de reporte válido como nombre de carpeta en Windows (sin `:`), p. ej. `2026-12-10T15-30-00Z_k3f9qa`. */
export const REPORT_ID_RE = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z_[a-z0-9]{6}$/

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

function secureRandom(): number {
  const buf = new Uint32Array(1)
  globalThis.crypto.getRandomValues(buf)
  return buf[0] / 2 ** 32
}

/** `random` se puede inyectar en pruebas; debe devolver valores en [0, 1). */
export function newReportId(date: Date = new Date(), random: () => number = secureRandom): string {
  const stamp = date.toISOString().slice(0, 19).replace(/:/g, '-') + 'Z'
  let suffix = ''
  for (let i = 0; i < 6; i++) suffix += ALPHABET[Math.floor(random() * ALPHABET.length)]
  return `${stamp}_${suffix}`
}

/** Mes UTC de una fecha ISO, para el nombre del archivo de eventos: `2026-12`. */
export function monthOf(isoDate: string): string {
  const d = new Date(isoDate)
  if (Number.isNaN(d.getTime())) throw new Error('Fecha inválida')
  return d.toISOString().slice(0, 7)
}
