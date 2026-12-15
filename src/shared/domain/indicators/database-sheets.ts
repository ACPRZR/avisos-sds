import { dayToExcelSerial, isoToDay } from '../dates'
import { COL, SHEETS } from './columns'
import type { Cell, RawReport, RawSheet } from './types'

/**
 * Base de datos → `RawReport` (US11, plan §3.2). Arma las hojas con los MISMOS nombres y
 * encabezados del Excel, así el dominio (reglas de zona, detalle, urgencia) no cambia.
 *
 * Las filas llegan tal como las devuelven las consultas de `DatabaseReportSource`: fechas como
 * 'aaaa-mm-dd' (texto, sin zona horaria), números como número y vacíos como null.
 * No hay nombres de participantes (no están en el esquema) ni la columna `Indicador` del Excel.
 */

type Text = string | null
type IsoDate = string | null

export type DbMasterRow = { fcp: string; manager_pf: Text; pf: Text; zona: Text; sds: Text }
export type DbNotWritingRow = {
  participant_id: string
  fcp: string
  writing_status: Text
  months_without_writing: number | null
  pending_relational_comm: Text
  pending_intro_comm: Text
}
export type DbLetterRow = {
  fcp: string
  participant_id: string
  letter_id: string
  /** 'presentacion' | 'relacional' (columna `category` de indicators.letter). */
  category: Text
  status: Text
  /** Tipos de `letter_type` unidos con ';', como en el Excel. */
  types: Text
  ibl_status: Text
  print_allowed_on: IsoDate
  printed_on: IsoDate
  returned_on: IsoDate
}
export type DbUpdateRow = {
  fcp: string
  participant_id: string
  sponsorship_status: Text
  age: number | null
  last_review_on: IsoDate
  review_status: Text
}
export type DbGiftRow = {
  fcp: string
  participant_id: Text
  gift_id: string
  record_type: Text
  gift_type: Text
  sub_type: Text
  status: Text
  opened_on: IsoDate
  amount: number | null
}

export type DbCutoffRows = {
  /** Fecha del corte (aaaa-mm-dd): con ella se calcula "Días Abierto". */
  cutoffDate: string
  master: DbMasterRow[]
  notWriting: DbNotWritingRow[]
  letters: DbLetterRow[]
  updates: DbUpdateRow[]
  gifts: DbGiftRow[]
}

/** 'aaaa-mm-dd' → número de serie de Excel (como trae las fechas el Excel). */
function serial(iso: IsoDate): Cell {
  const day = iso ? isoToDay(iso) : null
  return day === null ? null : dayToExcelSerial(day)
}

function sheet(name: string, header: string[], rows: Cell[][]): RawSheet {
  return { name, rows: [header, ...rows], firstRowNumber: 1 }
}

const L = COL.letters
const LETTER_HEADER = [
  COL.fcp,
  COL.id,
  L.letterId,
  L.status,
  L.type,
  L.allowed,
  L.printed,
  L.returned,
  L.ibl
]

function letterRow(r: DbLetterRow): Cell[] {
  return [
    r.fcp,
    r.participant_id,
    r.letter_id,
    r.status,
    r.types,
    serial(r.print_allowed_on),
    serial(r.printed_on),
    serial(r.returned_on),
    r.ibl_status
  ]
}

export function rawReportFromDatabase(db: DbCutoffRows): RawReport {
  const cutoff = isoToDay(db.cutoffDate)
  if (cutoff === null) throw new Error(`Fecha de corte inválida: ${db.cutoffDate}`)
  const M = COL.master
  const N = COL.noEscriben
  const U = COL.updates
  const G = COL.gifts

  return {
    source: 'database',
    sheets: [
      sheet(
        SHEETS.lista,
        [M.fcp, M.managerPf, M.pf, M.zona, M.sds],
        db.master.map((r) => [r.fcp, r.manager_pf, r.pf, r.zona, r.sds])
      ),
      sheet(
        SHEETS.noEscriben,
        [COL.id, N.status, N.months, N.relationalPending, N.presentationPending, COL.fcp],
        db.notWriting.map((r) => [
          r.participant_id,
          r.writing_status,
          r.months_without_writing,
          r.pending_relational_comm,
          r.pending_intro_comm,
          r.fcp
        ])
      ),
      sheet(
        SHEETS.presentacion,
        LETTER_HEADER,
        db.letters.filter((r) => r.category === 'presentacion').map(letterRow)
      ),
      sheet(
        SHEETS.relacionales,
        LETTER_HEADER,
        db.letters.filter((r) => r.category === 'relacional').map(letterRow)
      ),
      sheet(
        SHEETS.actualizaciones,
        [COL.fcp, COL.id, U.sponsorship, U.age, U.lastReview, U.reviewStatus],
        db.updates.map((r) => [
          r.fcp,
          r.participant_id,
          r.sponsorship_status,
          r.age,
          serial(r.last_review_on),
          r.review_status
        ])
      ),
      sheet(
        SHEETS.regalos,
        [
          COL.fcp,
          COL.id,
          G.giftId,
          G.recordType,
          G.giftType,
          G.giftSubType,
          G.status,
          G.daysOpen,
          G.amount
        ],
        db.gifts.map((r) => {
          const opened = r.opened_on ? isoToDay(r.opened_on) : null
          return [
            r.fcp,
            r.participant_id,
            r.gift_id,
            r.record_type,
            r.gift_type,
            r.sub_type,
            r.status,
            opened === null ? null : cutoff - opened,
            r.amount
          ]
        })
      )
    ]
  }
}
