import { evalDaysOpenGt } from '../zones'
import { COL, SHEETS } from './columns'
import { collector, ruleOf } from './collect'
import { num, text } from './table'
import type { IndicatorDefinition } from './types'

/**
 * Regalos (spec §6, FR-012): con ID → pendiente del participante; sin ID (Project Gifts) → pendiente
 * del FCP. Fuera de zona si "Días Abierto" > 74.
 */
export const regalos: IndicatorDefinition = {
  id: 'regalos',
  label: 'Regalos',
  shortLabel: 'Regalos',
  sheet: SHEETS.regalos,
  level: 'mixed',
  ruleKind: 'days_open_gt',
  requiredColumns: [COL.id, COL.fcp, COL.gifts.daysOpen],

  parse(table, ctx) {
    const rule = ruleOf(ctx, 'days_open_gt')
    const c = collector('regalos', table.sheet)
    const G = COL.gifts

    for (const row of table.rows) {
      const fcpCode = text(row, COL.fcp).toUpperCase()
      if (!fcpCode) {
        c.skip(row, 'Sin FCP')
        continue
      }
      const daysOpen = num(row, G.daysOpen)
      if (daysOpen === null) {
        c.skip(row, 'Sin "Días Abierto"')
        continue
      }
      const id = text(row, COL.id)
      const amount = num(row, G.amount)
      c.add(
        row,
        { fcpCode, participantId: id || null, ...evalDaysOpenGt(daysOpen, rule) },
        {
          giftId: text(row, G.giftId),
          recordType: text(row, G.recordType),
          giftType: text(row, G.giftType),
          giftSubType: text(row, G.giftSubType),
          giftStatus: text(row, G.status),
          amount: amount === null ? '' : String(amount),
          daysOpen: String(daysOpen)
        }
      )
    }
    return c.result()
  }
}
