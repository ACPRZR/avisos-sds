import { monthsBetween, type EpochDay } from './dates'
import type { ZoneRule } from './types'

/**
 * Zona aceptable (spec §6.1): replica la columna `Indicador` del Excel, pero calculada con la
 * fecha de corte del reporte (no con el `HOY()` del Excel, que cambia cada vez que se abre).
 * Verificado contra el reporte del 14-dic: 100 % de coincidencia en cartas y actualizaciones.
 */

type Rule<K extends ZoneRule['kind']> = Extract<ZoneRule, { kind: K }>

export type ZoneResult = {
  outOfZone: boolean
  delay: { value: number; unit: 'days' | 'months' }
  /** Actualizaciones: "Atraso Excesivo". */
  severe?: boolean
}

/** No escriben: "Meses sin escribir" > límite (7). */
export function evalMonthsGt(months: number, rule: Rule<'months_gt'>): ZoneResult {
  return { outOfZone: months > rule.limit, delay: { value: months, unit: 'months' } }
}

export type LetterDates = {
  allowedDay: EpochDay | null
  printedDay: EpochDay | null
  returnedDay: EpochDay | null
  /** Estado de Carta IBL = "Permitido". */
  iblAllowed: boolean
}

/**
 * Vencimiento de una carta (spec §6.1):
 * - ya regresó a la oficina de campo → la fecha de regreso;
 * - impresa sin regresar → fecha de impresión + 15 días (IBL "Permitido") o + 30;
 * - sin imprimir → fecha en que se permite la impresión + 15 / 30.
 */
export function letterDueDay(dates: LetterDates, rule: Rule<'letter_overdue'>): EpochDay | null {
  if (dates.returnedDay !== null) return dates.returnedDay
  const grace = dates.iblAllowed ? rule.graceAllowedDays : rule.graceOtherDays
  if (dates.printedDay !== null) return dates.printedDay + grace
  if (dates.allowedDay !== null) return dates.allowedDay + grace
  return null
}

/** Cartas: días en atraso = corte − vencimiento; fuera de zona si > 0. `null` si no hay fechas. */
export function evalLetter(
  dates: LetterDates,
  cutoff: EpochDay,
  rule: Rule<'letter_overdue'>
): (ZoneResult & { dueDay: EpochDay }) | null {
  const dueDay = letterDueDay(dates, rule)
  if (dueDay === null) return null
  const daysLate = cutoff - dueDay
  return { outOfZone: daysLate > 0, delay: { value: daysLate, unit: 'days' }, dueDay }
}

/** Actualizaciones: meses desde la última revisión; > 18 "Atraso", > 23 "Atraso Excesivo". */
export function evalMonthsSinceReview(
  reviewDay: EpochDay,
  cutoff: EpochDay,
  rule: Rule<'months_since_review'>
): ZoneResult {
  const months = monthsBetween(reviewDay, cutoff)
  return {
    outOfZone: months > rule.limit,
    severe: months > rule.severeLimit,
    delay: { value: months, unit: 'months' }
  }
}

/** Regalos: "Días Abierto" > límite (74). */
export function evalDaysOpenGt(days: number, rule: Rule<'days_open_gt'>): ZoneResult {
  return { outOfZone: days > rule.limit, delay: { value: days, unit: 'days' } }
}
