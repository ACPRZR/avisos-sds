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

/**
 * De lo que está en zona ("por vencer") se guarda solo lo que necesita el aviso por participante
 * (FR-124): ID de la carta, fechas y tipo de regalo. Ningún nombre ni estado (plan §2.5).
 */
const IN_ZONE_KEYS = ['letterId', 'dueDate', 'lastReviewDate', 'giftType', 'giftSubType']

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
      // El detalle completo (nombres, fechas) solo se guarda para lo que está fuera de zona.
      if (extra && pending.outOfZone) p.extra = compact(extra)
      else if (extra) {
        const kept = compact(Object.fromEntries(IN_ZONE_KEYS.map((k) => [k, extra[k] ?? ''])))
        if (Object.keys(kept).length > 0) p.extra = kept
      }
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
