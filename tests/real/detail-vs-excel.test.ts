import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dayToIso, isoToDay } from '@shared/domain/dates'
import { DEFAULT_ZONES } from '@shared/domain/defaults'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
import { runImport } from '@shared/domain/import'
import { COL, SHEETS } from '@shared/domain/indicators/columns'
import { day, findSheet, locateTable, num, text } from '@shared/domain/indicators/table'
import type { TableRow } from '@shared/domain/indicators/types'
import { readWorkbook } from '../../src/main/services/report-source'

/**
 * Prueba de datos del 15-dic (opcional, con el Excel REAL): lo que muestran las tablas del detalle
 * del Foco es exactamente lo que dice el Excel, campo por campo, para cada caso fuera de zona.
 * Compara contra las columnas que el propio Excel calcula (Días en atraso, Vencimiento, Meses
 * atraso, Días Abierto…). Solo imprime totales: ningún nombre ni ID.
 *   $env:INDICADORES_REAL_XLSX='C:\ruta\Reporte.xlsx'; npm test
 */
const file = process.env['INDICADORES_REAL_XLSX']

const iso = (row: TableRow, col: string): string => {
  const d = day(row, col)
  return d === null ? '' : dayToIso(d)
}
const numText = (row: TableRow, col: string): string => {
  const n = num(row, col)
  return n === null ? '' : String(n)
}

describe.skipIf(!file)(
  'Excel real del 14-dic: tablas del detalle = Excel (campo por campo)',
  () => {
    it('cada valor del detalle coincide con su celda del Excel', () => {
      const raw = readWorkbook(readFileSync(file as string))
      const { pendings } = runImport(raw, {
        cutoffDay: isoToDay('2026-12-14') as number,
        settings: { zones: DEFAULT_ZONES, enabledIndicators: [...INDICATOR_IDS] }
      })
      const rows = (sheet: string, key: string): Map<string, TableRow> => {
        const located = locateTable(findSheet(raw, sheet)!, [key])
        if ('missing' in located) throw new Error(`Falta ${key} en ${sheet}`)
        return new Map(located.table.rows.map((r) => [text(r, key), r]))
      }
      const L = COL.letters
      const letters = new Map([
        ...rows(SHEETS.presentacion, L.letterId),
        ...rows(SHEETS.relacionales, L.letterId)
      ])
      const writers = rows(SHEETS.noEscriben, COL.id)
      const updates = rows(SHEETS.actualizaciones, COL.id)
      const gifts = rows(SHEETS.regalos, COL.gifts.giftId)

      const checked: Record<string, number> = {}
      const wrong: Record<string, number> = {}
      const check = (field: string, ours: string | undefined, excel: string): void => {
        checked[field] = (checked[field] ?? 0) + 1
        if ((ours ?? '') !== excel) wrong[field] = (wrong[field] ?? 0) + 1
      }

      for (const p of pendings) {
        if (!p.outOfZone) continue
        const x = p.extra ?? {}
        if (p.indicatorId === 'cartas_relacionales' || p.indicatorId === 'cartas_presentacion') {
          const r = letters.get(x.letterId ?? '')
          check('carta: fila encontrada', r ? 'sí' : 'no', 'sí')
          if (!r) continue
          check('carta: participante', p.participantId ?? '', text(r, COL.id))
          check('carta: FCP', p.fcpCode, text(r, COL.fcp))
          check('carta: estatus', x.letterStatus, text(r, L.status))
          check('carta: tipo', x.communicationType, text(r, L.type))
          check('carta: IBL', x.iblStatus, text(r, L.ibl))
          check('carta: vencimiento', x.dueDate, iso(r, 'Vencimiento'))
          check('carta: días de atraso', x.daysLate, numText(r, 'Días en atraso'))
          check('carta: cuenta', x.accountName, text(r, L.account))
        } else if (p.indicatorId === 'no_escriben') {
          const r = writers.get(p.participantId ?? '')
          check('no escriben: fila encontrada', r ? 'sí' : 'no', 'sí')
          if (!r) continue
          check('no escriben: meses', x.monthsWithoutWriting, numText(r, COL.noEscriben.months))
          check('no escriben: estado', x.status, text(r, COL.noEscriben.status))
          check(
            'no escriben: relacional pend.',
            x.relationalPending,
            text(r, COL.noEscriben.relationalPending)
          )
          check(
            'no escriben: presentación pend.',
            x.presentationPending,
            text(r, COL.noEscriben.presentationPending)
          )
          check('no escriben: nombre', x.name, text(r, COL.noEscriben.name))
        } else if (
          p.indicatorId === 'act_patrocinados' ||
          p.indicatorId === 'act_no_patrocinados'
        ) {
          const r = updates.get(p.participantId ?? '')
          check('actualización: fila encontrada', r ? 'sí' : 'no', 'sí')
          if (!r) continue
          check('actualización: meses de atraso', x.monthsLate, numText(r, 'Meses atraso'))
          check('actualización: última revisión', x.lastReviewDate, iso(r, COL.updates.lastReview))
          check(
            'actualización: estatus revisión',
            x.reviewStatus,
            text(r, COL.updates.reviewStatus)
          )
          check('actualización: edad', x.age, numText(r, COL.updates.age))
          check('actualización: nivel', x.level, text(r, COL.indicador))
        } else if (p.indicatorId === 'regalos') {
          const r = gifts.get(x.giftId ?? '')
          check('regalo: fila encontrada', r ? 'sí' : 'no', 'sí')
          if (!r) continue
          check('regalo: FCP', p.fcpCode, text(r, COL.fcp))
          check('regalo: días abierto', x.daysOpen, numText(r, COL.gifts.daysOpen))
          check('regalo: monto', x.amount, numText(r, COL.gifts.amount))
          check('regalo: estatus', x.giftStatus, text(r, COL.gifts.status))
          check('regalo: tipo', x.giftType, text(r, COL.gifts.giftType))
          check('regalo: subtipo', x.giftSubType, text(r, COL.gifts.giftSubType))
        }
      }

      console.table(
        Object.keys(checked).map((field) => ({
          campo: field,
          revisados: checked[field],
          distintos: wrong[field] ?? 0
        }))
      )
      expect(wrong).toEqual({})
      expect(Object.values(checked).reduce((a, b) => a + b, 0)).toBeGreaterThan(14563 * 4)
    }, 60_000)
  }
)
