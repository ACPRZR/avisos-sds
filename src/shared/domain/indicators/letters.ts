import { dayToIso } from '../dates'
import { normalizeText } from '../normalize'
import { evalLetter } from '../zones'
import { COL, IBL_ALLOWED } from './columns'
import { collector, fcpOf, ruleOf } from './collect'
import { day, text } from './table'
import type { IndicatorDefinition } from './types'

/**
 * Cartas de presentación y relacionales (mismas columnas y regla). El vencimiento se recalcula
 * con la fecha de corte (spec §6.1); la columna `Vencimiento` del Excel no se usa.
 */
export function letterIndicator(cfg: {
  id: 'cartas_presentacion' | 'cartas_relacionales'
  label: string
  shortLabel: string
  sheet: string
}): IndicatorDefinition {
  const L = COL.letters
  return {
    ...cfg,
    level: 'participant',
    ruleKind: 'letter_overdue',
    requiredColumns: [COL.id, COL.fcp, L.allowed, L.printed, L.returned, L.ibl],

    parse(table, ctx) {
      const rule = ruleOf(ctx, 'letter_overdue')
      const c = collector(cfg.id, table.sheet)

      for (const row of table.rows) {
        const id = text(row, COL.id)
        if (!id) {
          c.skip(row, 'Sin ID Participante')
          continue
        }
        const ibl = text(row, L.ibl)
        const zone = evalLetter(
          {
            allowedDay: day(row, L.allowed),
            printedDay: day(row, L.printed),
            returnedDay: day(row, L.returned),
            iblAllowed: normalizeText(ibl) === IBL_ALLOWED
          },
          ctx.cutoffDay,
          rule
        )
        if (!zone) {
          c.skip(row, 'Sin fechas para calcular el vencimiento')
          continue
        }
        const { dueDay, ...result } = zone
        c.add(
          row,
          { fcpCode: fcpOf(text(row, COL.fcp), id), participantId: id, ...result },
          {
            accountName: text(row, L.account),
            letterId: text(row, L.letterId),
            letterStatus: text(row, L.status),
            communicationType: text(row, L.type),
            iblStatus: ibl,
            dueDate: dayToIso(dueDay),
            daysLate: String(result.delay.value)
          }
        )
      }
      return c.result()
    }
  }
}
