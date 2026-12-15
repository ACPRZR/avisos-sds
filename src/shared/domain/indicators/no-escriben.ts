import { evalMonthsGt } from '../zones'
import { COL, SHEETS } from './columns'
import { collector, fcpOf, ruleOf } from './collect'
import { num, text } from './table'
import type { IndicatorDefinition } from './types'

/** No escriben (spec §6): cada fila con ID = 1 pendiente; fuera de zona si "Meses sin escribir" > 7. */
export const noEscriben: IndicatorDefinition = {
  id: 'no_escriben',
  label: 'No escriben',
  shortLabel: 'No escriben',
  sheet: SHEETS.noEscriben,
  level: 'participant',
  ruleKind: 'months_gt',
  requiredColumns: [COL.id, COL.noEscriben.months],

  parse(table, ctx) {
    const rule = ruleOf(ctx, 'months_gt')
    const c = collector('no_escriben', table.sheet)
    const N = COL.noEscriben

    for (const row of table.rows) {
      const id = text(row, COL.id)
      if (!id) {
        c.skip(row, 'Sin ID Participante')
        continue
      }
      const months = num(row, N.months)
      if (months === null) {
        c.skip(row, 'Sin "Meses sin escribir"')
        continue
      }
      // El FCP sale de los 6 primeros caracteres del ID, igual que la fórmula del Excel.
      const fcpCode = fcpOf(id.slice(0, 6), id)
      c.add(
        row,
        { fcpCode, participantId: id, ...evalMonthsGt(months, rule) },
        {
          name: text(row, N.name),
          status: text(row, N.status),
          monthsWithoutWriting: String(months),
          relationalPending: text(row, N.relationalPending),
          presentationPending: text(row, N.presentationPending)
        }
      )
    }
    return c.result()
  }
}
