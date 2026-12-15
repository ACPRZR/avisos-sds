import { dayToIso } from '../dates'
import { normalizeText } from '../normalize'
import { evalMonthsSinceReview } from '../zones'
import { COL, SHEETS } from './columns'
import { collector, fcpOf, ruleOf } from './collect'
import { day, num, text } from './table'
import type { IndicatorDefinition } from './types'

/** Actualizaciones (patrocinados y no patrocinados): misma hoja, se separan por "Estado del Patrocinio". */

/** yes = la fila es de este indicador · no = es del otro · unknown = estado que no se reconoce */
type Accepts = (normalizedStatus: string) => 'yes' | 'no' | 'unknown'

export function updatesIndicator(cfg: {
  id: 'act_patrocinados' | 'act_no_patrocinados'
  label: string
  shortLabel: string
  accepts: Accepts
}): IndicatorDefinition {
  const U = COL.updates
  return {
    id: cfg.id,
    label: cfg.label,
    shortLabel: cfg.shortLabel,
    sheet: SHEETS.actualizaciones,
    level: 'participant',
    ruleKind: 'months_since_review',
    requiredColumns: [COL.id, COL.fcp, U.sponsorship, U.lastReview],

    parse(table, ctx) {
      const rule = ruleOf(ctx, 'months_since_review')
      const c = collector(cfg.id, table.sheet)

      for (const row of table.rows) {
        const status = text(row, U.sponsorship)
        const accepted = cfg.accepts(normalizeText(status))
        if (accepted === 'no') continue
        if (accepted === 'unknown') {
          c.skip(row, 'Estado del patrocinio no reconocido')
          continue
        }
        const id = text(row, COL.id)
        if (!id) {
          c.skip(row, 'Sin ID Participante')
          continue
        }
        const reviewDay = day(row, U.lastReview)
        if (reviewDay === null) {
          c.skip(row, 'Sin fecha de la última revisión')
          continue
        }
        const zone = evalMonthsSinceReview(reviewDay, ctx.cutoffDay, rule)
        const age = num(row, U.age)
        c.add(
          row,
          { fcpCode: fcpOf(text(row, COL.fcp), id), participantId: id, ...zone },
          {
            name: text(row, U.name),
            sponsorshipStatus: status,
            age: age === null ? '' : String(age),
            lastReviewDate: dayToIso(reviewDay),
            reviewStatus: text(row, U.reviewStatus),
            monthsLate: String(zone.delay.value),
            level: zone.severe ? 'Atraso Excesivo' : 'Atraso'
          }
        )
      }
      return c.result()
    }
  }
}
