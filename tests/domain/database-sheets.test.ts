import { describe, expect, it } from 'vitest'
import { dayToIso, isoToDay, type EpochDay } from '@shared/domain/dates'
import { DEFAULT_ZONES } from '@shared/domain/defaults'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
import { runImport } from '@shared/domain/import'
import { COL, SHEETS } from '@shared/domain/indicators/columns'
import {
  rawReportFromDatabase,
  type DbCutoffRows,
  type DbLetterRow
} from '@shared/domain/indicators/database-sheets'
import { day, findSheet, locateTable, num, text } from '@shared/domain/indicators/table'
import type { RawReport, TableRow } from '@shared/domain/indicators/types'
import { readWorkbook } from '../../src/main/services/report-source'
import { buildFixtureWorkbook, FIXTURE_EXPECTED } from '../fixtures/generate-fixture'

const CUTOFF = FIXTURE_EXPECTED.cutoffDate
const cutoffDay = isoToDay(CUTOFF) as EpochDay
const settings = { zones: DEFAULT_ZONES, enabledIndicators: [...INDICATOR_IDS] }

/** Filas de una hoja del Excel (para simular lo que la carga deja en la base). */
function rowsOf(raw: RawReport, sheet: string, required: string[]): TableRow[] {
  const s = findSheet(raw, sheet)
  if (!s) return []
  const located = locateTable(s, required)
  return 'table' in located ? located.table.rows : []
}

const iso = (d: EpochDay | null): string | null => (d === null ? null : dayToIso(d))
const orNull = (s: string): string | null => (s === '' ? null : s)

/**
 * Hace con el Excel sintético lo mismo que `npm run db:csv` + `db/cargar_corte.sql`:
 * columnas del esquema, fechas como fecha, "Días Abierto" → opened_on, sin nombres ni `Indicador`.
 */
function asDatabaseRows(raw: RawReport): DbCutoffRows {
  const L = COL.letters
  const letters = (sheet: string, category: string): DbLetterRow[] =>
    rowsOf(raw, sheet, [COL.id]).map((r) => ({
      fcp: text(r, COL.fcp),
      participant_id: text(r, COL.id),
      letter_id: text(r, L.letterId),
      category,
      status: orNull(text(r, L.status)),
      types: orNull(text(r, L.type)),
      ibl_status: orNull(text(r, L.ibl)),
      print_allowed_on: iso(day(r, L.allowed)),
      printed_on: iso(day(r, L.printed)),
      returned_on: iso(day(r, L.returned))
    }))
  return {
    cutoffDate: CUTOFF,
    master: rowsOf(raw, SHEETS.lista, [COL.master.fcp]).map((r) => ({
      fcp: text(r, COL.master.fcp),
      manager_pf: orNull(text(r, COL.master.managerPf)),
      pf: orNull(text(r, COL.master.pf)),
      zona: orNull(text(r, COL.master.zona)),
      sds: orNull(text(r, COL.master.sds))
    })),
    notWriting: rowsOf(raw, SHEETS.noEscriben, [COL.id]).map((r) => ({
      participant_id: text(r, COL.id),
      fcp: text(r, COL.fcp),
      writing_status: orNull(text(r, COL.noEscriben.status)),
      months_without_writing: num(r, COL.noEscriben.months),
      pending_relational_comm: orNull(text(r, COL.noEscriben.relationalPending)),
      pending_intro_comm: orNull(text(r, COL.noEscriben.presentationPending))
    })),
    letters: [
      ...letters(SHEETS.presentacion, 'presentacion'),
      ...letters(SHEETS.relacionales, 'relacional')
    ],
    updates: rowsOf(raw, SHEETS.actualizaciones, [COL.id]).map((r) => ({
      fcp: text(r, COL.fcp),
      participant_id: text(r, COL.id),
      sponsorship_status: orNull(text(r, COL.updates.sponsorship)),
      age: num(r, COL.updates.age),
      last_review_on: iso(day(r, COL.updates.lastReview)),
      review_status: orNull(text(r, COL.updates.reviewStatus))
    })),
    gifts: rowsOf(raw, SHEETS.regalos, [COL.gifts.giftId]).map((r) => {
      const days = num(r, COL.gifts.daysOpen)
      return {
        fcp: text(r, COL.fcp),
        participant_id: orNull(text(r, COL.id)),
        gift_id: text(r, COL.gifts.giftId),
        record_type: orNull(text(r, COL.gifts.recordType)),
        gift_type: orNull(text(r, COL.gifts.giftType)),
        sub_type: orNull(text(r, COL.gifts.giftSubType)),
        status: orNull(text(r, COL.gifts.status)),
        opened_on: days === null ? null : dayToIso(cutoffDay - days),
        amount: num(r, COL.gifts.amount)
      }
    })
  }
}

/** Lo que importa de un pendiente (el detalle `extra` puede diferir: la base no tiene nombres). */
const essence = (p: {
  indicatorId: string
  fcpCode: string
  participantId: string | null
  outOfZone: boolean
  delay?: unknown
  severe?: boolean
}): string =>
  JSON.stringify([p.indicatorId, p.fcpCode, p.participantId, p.outOfZone, p.delay, !!p.severe])

describe('rawReportFromDatabase (US11, T078)', () => {
  it('arma las hojas del Excel con sus encabezados y fechas como número de serie', () => {
    const raw = rawReportFromDatabase({
      cutoffDate: '2026-12-14',
      master: [{ fcp: 'PE0001', manager_pf: 'M', pf: 'P', zona: 'Norte', sds: 'S' }],
      notWriting: [],
      letters: [
        {
          fcp: 'PE0001',
          participant_id: 'PE0001001',
          letter_id: 'C1',
          category: 'relacional',
          status: 'Impresa',
          types: 'Carta de Respuesta;Otra',
          ibl_status: 'Permitido',
          print_allowed_on: '2026-12-01',
          printed_on: null,
          returned_on: null
        }
      ],
      updates: [],
      gifts: [
        {
          fcp: 'PE0001',
          participant_id: null,
          gift_id: 'GI-1',
          record_type: 'Project Gift',
          gift_type: 'Patrocinio',
          sub_type: null,
          status: 'Abierto',
          opened_on: '2026-09-01',
          amount: 100.5
        }
      ]
    })
    expect(raw.source).toBe('database')
    expect(raw.sheets.map((s) => s.name)).toEqual([
      SHEETS.lista,
      SHEETS.noEscriben,
      SHEETS.presentacion,
      SHEETS.relacionales,
      SHEETS.actualizaciones,
      SHEETS.regalos
    ])
    const rel = findSheet(raw, SHEETS.relacionales)
    expect(rel?.rows[0]).toContain(COL.letters.allowed)
    // 2026-12-01 = serie 46357 en Excel
    expect(rel?.rows[1]).toContain(46357)
    expect(findSheet(raw, SHEETS.presentacion)?.rows).toHaveLength(1) // solo el encabezado
    // Días Abierto = 14-dic − 1-sep = 104
    expect(findSheet(raw, SHEETS.regalos)?.rows[1]).toContain(104)
  })

  it('el Excel sintético da EXACTAMENTE los mismos pendientes por la ruta de la base', () => {
    const excelRaw = readWorkbook(buildFixtureWorkbook())
    const fromExcel = runImport(excelRaw, { cutoffDay, settings })
    const fromDb = runImport(rawReportFromDatabase(asDatabaseRows(excelRaw)), {
      cutoffDay,
      settings
    })
    expect(fromDb.errors).toEqual([])
    expect(fromDb.pendings.map(essence).sort()).toEqual(fromExcel.pendings.map(essence).sort())
    expect(fromDb.pendings.filter((p) => p.outOfZone)).toHaveLength(FIXTURE_EXPECTED.totalOutOfZone)
    expect(fromDb.fcps.map((f) => f.code)).toEqual(fromExcel.fcps.map((f) => f.code))
  })
})
