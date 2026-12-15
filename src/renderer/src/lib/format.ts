/** Formatos para la interfaz (es-PE). */

const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto' })
const dayMonth = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short' })

/** "hace un momento", "hace 3 minutos", "ayer"… */
export function timeAgo(iso: string | null, now: number = Date.now()): string {
  if (!iso) return 'sin datos'
  const seconds = Math.round((now - Date.parse(iso)) / 1000)
  if (seconds < 60) return 'hace un momento'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return relative.format(-minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (hours < 24) return relative.format(-hours, 'hour')
  return relative.format(-Math.round(hours / 24), 'day')
}

/**
 * "10 DIC" para etiquetas en mono. Acepta una fecha ISO completa o solo el día ("2026-12-21",
 * como la fecha de corte): ese caso se lee como día LOCAL, porque "2026-12-21" a secas es medianoche
 * UTC y en Perú (UTC−5) caería en el día anterior.
 */
export function shortDay(iso: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso)
  return dayMonth.format(date).replace('.', '').toUpperCase()
}

/** Iniciales para el círculo del usuario: "María López" → "ML". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters =
    words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

const dateTime = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit'
})

/** "14 dic, 10:32" para listas. */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso)).replace('.', '')
}

/** ¿La fecha está dentro de los últimos `days` días? */
export function isWithinDays(iso: string, days: number, now: number = Date.now()): boolean {
  return now - Date.parse(iso) <= days * 86_400_000
}

/** "51987654321" → "+51 987 654 321". Otros países: "+" y los dígitos. */
export function formatPhone(phone: string): string {
  const pe = /^51(\d{3})(\d{3})(\d{3})$/.exec(phone)
  if (pe) return `+51 ${pe[1]} ${pe[2]} ${pe[3]}`
  return phone ? `+${phone}` : ''
}

const numbers = new Intl.NumberFormat('es-PE')

/** 14563 → "14,563" (formato de Perú). */
export function formatNumber(n: number): string {
  return numbers.format(n)
}

/** "03" */
export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}
