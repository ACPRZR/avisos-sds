import type { IndicatorId, Pending, ZoneRule } from '../types'
import { excelSaysOutOfZone } from './table'
import type { ParseContext, ParseResult, TableRow } from './types'

/** Ayudas comunes de los indicadores: juntar pendientes, filas descartadas y diferencias con el Excel. */

export type Collector = {
  skip: (row: TableRow, reason: string) => void
  add: (
    row: TableRow,
    pending: Omit<Pending, 'indicatorId' | 'extra'>,
    extra?: Record<string, string>
  ) => void
  result: () => ParseResult
}

/** Solo columnas con valor: el snapshot guarda lo mínimo (plan §2.5). */
function compact(extra: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== ''))
}

export function collector(indicatorId: IndicatorId, sheet: string): Collector {
  const out: ParseResult = { pendings: [], skipped: [], mismatches: [], excelCompared: 0 }
  return {
    skip: (row, reason) => {
      out.skipped.push({ indicatorId, sheet, row: row.rowNumber, reason })
    },
    add: (row, pending, extra) => {
      const p: Pending = { indicatorId, ...pending }
      if (pending.severe === undefined) delete p.severe
      // Los datos del detalle (nombres, fechas) solo se guardan para lo que está fuera de zona.
      if (extra && pending.outOfZone) p.extra = compact(extra)
      out.pendings.push(p)

      const excel = excelSaysOutOfZone(row)
      if (excel !== null) {
        out.excelCompared++
        if (excel !== pending.outOfZone) {
          out.mismatches.push({
            indicatorId,
            row: row.rowNumber,
            fcpCode: pending.fcpCode,
            ours: pending.outOfZone,
            excel
          })
        }
      }
    },
    result: () => out
  }
}

/** La regla de zona del contexto, del tipo que espera el indicador. */
export function ruleOf<K extends ZoneRule['kind']>(
  ctx: ParseContext,
  kind: K
): Extract<ZoneRule, { kind: K }> {
  if (ctx.rule.kind !== kind) throw new Error(`Regla de zona inesperada: ${ctx.rule.kind}`)
  return ctx.rule as Extract<ZoneRule, { kind: K }>
}

/** Código de FCP en mayúsculas; si la columna viene vacía, los 6 primeros caracteres del ID (como el Excel). */
export function fcpOf(fcpCell: string, participantId: string): string {
  return (fcpCell || participantId.slice(0, 6)).toUpperCase()
}
