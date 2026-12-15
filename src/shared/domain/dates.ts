/**
 * Fechas como "día calendario": entero de días desde 1970-01-01 (UTC).
 * Así los cálculos no dependen de la zona horaria de la PC (un `Date` local puede correr un día).
 */

export type EpochDay = number

const MS_DAY = 86_400_000
/** Número de serie de Excel del 1970-01-01. */
const EXCEL_EPOCH = 25_569

export function excelSerialToDay(serial: number): EpochDay {
  return Math.floor(serial) - EXCEL_EPOCH
}

export function dayToExcelSerial(day: EpochDay): number {
  return day + EXCEL_EPOCH
}

function utcDay(year: number, month0: number, date: number): EpochDay | null {
  const ms = Date.UTC(year, month0, date)
  const d = new Date(ms)
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month0 || d.getUTCDate() !== date)
    return null
  return Math.round(ms / MS_DAY)
}

/** "2026-12-14" (también acepta "2026-12-14T…"). */
export function isoToDay(iso: string): EpochDay | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim())
  return m ? utcDay(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** "14/12/2026" (formato peruano día/mes/año). */
export function dmyToDay(text: string): EpochDay | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim())
  return m ? utcDay(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null
}

export function dayToIso(day: EpochDay): string {
  return new Date(day * MS_DAY).toISOString().slice(0, 10)
}

/** Convierte una celda a día: serie de Excel (número), `Date`, "aaaa-mm-dd" o "dd/mm/aaaa". */
export function toDay(cell: unknown): EpochDay | null {
  if (typeof cell === 'number')
    return Number.isFinite(cell) && cell > 0 ? excelSerialToDay(cell) : null
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime())
      ? null
      : utcDay(cell.getFullYear(), cell.getMonth(), cell.getDate())
  }
  if (typeof cell === 'string' && cell.trim()) return isoToDay(cell) ?? dmyToDay(cell)
  return null
}

/** Día calendario de hoy en la PC (para la fecha de corte por defecto). */
export function todayDay(now: Date = new Date()): EpochDay {
  return Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS_DAY)
}

/** Meses completos entre dos días, igual que `DATEDIF(desde; hasta; "m")` de Excel. */
export function monthsBetween(from: EpochDay, to: EpochDay): number {
  const f = new Date(from * MS_DAY)
  const t = new Date(to * MS_DAY)
  let months = (t.getUTCFullYear() - f.getUTCFullYear()) * 12 + (t.getUTCMonth() - f.getUTCMonth())
  if (t.getUTCDate() < f.getUTCDate()) months--
  return months
}

/** El mismo día `months` meses después (negativo = antes). Ajusta al último día del mes. */
export function addMonths(day: EpochDay, months: number): EpochDay {
  const d = new Date(day * MS_DAY)
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1))
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate()
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay))
  return Math.round(target.getTime() / MS_DAY)
}
