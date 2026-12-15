import { describe, expect, it } from 'vitest'
import {
  addMonths,
  dayToIso,
  dmyToDay,
  excelSerialToDay,
  isoToDay,
  monthsBetween,
  toDay
} from '@shared/domain/dates'
import { DEFAULT_ZONES } from '@shared/domain/defaults'
import {
  evalDaysOpenGt,
  evalLetter,
  evalMonthsGt,
  evalMonthsSinceReview,
  letterDueDay
} from '@shared/domain/zones'

const day = (iso: string): number => isoToDay(iso) as number
const Z = DEFAULT_ZONES

describe('dates', () => {
  it('convierte la serie de Excel sin depender de la zona horaria', () => {
    expect(dayToIso(excelSerialToDay(46370))).toBe('2026-12-14')
    expect(dayToIso(excelSerialToDay(46370.75))).toBe('2026-12-14')
  })

  it('lee celdas de varios tipos', () => {
    expect(toDay('2026-12-14')).toBe(day('2026-12-14'))
    expect(toDay('14/12/2026')).toBe(day('2026-12-14'))
    expect(toDay(46370)).toBe(day('2026-12-14'))
    expect(toDay('')).toBeNull()
    expect(toDay('31/02/2026')).toBeNull()
    expect(dmyToDay('no')).toBeNull()
  })

  it('monthsBetween = DATEDIF "m" (meses completos)', () => {
    expect(monthsBetween(day('2025-06-14'), day('2026-12-14'))).toBe(18)
    expect(monthsBetween(day('2025-06-15'), day('2026-12-14'))).toBe(17)
    expect(monthsBetween(day('2026-01-31'), day('2026-02-28'))).toBe(0)
  })

  it('addMonths ajusta al último día del mes', () => {
    expect(dayToIso(addMonths(day('2026-03-31'), -1))).toBe('2026-02-28')
    expect(dayToIso(addMonths(day('2026-12-14'), -18))).toBe('2025-06-14')
  })
})

describe('zonas (spec §6.1)', () => {
  it('no escriben: > 7 meses', () => {
    expect(evalMonthsGt(7, Z.no_escriben as never).outOfZone).toBe(false)
    expect(evalMonthsGt(8, Z.no_escriben as never).outOfZone).toBe(true)
  })

  it('vencimiento de cartas: regreso > impresión + gracia > permite + gracia', () => {
    const rule = Z.cartas_relacionales as never
    const base = { allowedDay: 100, printedDay: 110, returnedDay: 120, iblAllowed: true }
    expect(letterDueDay(base, rule)).toBe(120)
    expect(letterDueDay({ ...base, returnedDay: null }, rule)).toBe(125)
    expect(letterDueDay({ ...base, returnedDay: null, iblAllowed: false }, rule)).toBe(140)
    expect(letterDueDay({ ...base, returnedDay: null, printedDay: null }, rule)).toBe(115)
    expect(
      letterDueDay(
        { allowedDay: null, printedDay: null, returnedDay: null, iblAllowed: true },
        rule
      )
    ).toBeNull()
  })

  it('cartas: 0 días en zona, 1 día fuera', () => {
    const rule = Z.cartas_presentacion as never
    const dates = { allowedDay: 100, printedDay: null, returnedDay: null, iblAllowed: true }
    expect(evalLetter(dates, 115, rule)?.outOfZone).toBe(false)
    expect(evalLetter(dates, 116, rule)).toMatchObject({
      outOfZone: true,
      delay: { value: 1, unit: 'days' }
    })
  })

  it('actualizaciones: > 18 Atraso, > 23 Atraso Excesivo', () => {
    const rule = Z.act_patrocinados as never
    const cutoff = day('2026-12-14')
    expect(evalMonthsSinceReview(day('2025-06-14'), cutoff, rule)).toMatchObject({
      outOfZone: false,
      severe: false
    })
    expect(evalMonthsSinceReview(day('2025-05-14'), cutoff, rule)).toMatchObject({
      outOfZone: true,
      severe: false
    })
    expect(evalMonthsSinceReview(day('2024-11-14'), cutoff, rule)).toMatchObject({
      outOfZone: true,
      severe: true
    })
  })

  it('regalos: > 74 días', () => {
    expect(evalDaysOpenGt(74, Z.regalos as never).outOfZone).toBe(false)
    expect(evalDaysOpenGt(75, Z.regalos as never).outOfZone).toBe(true)
  })
})
