import { COL, SHEETS } from './columns'
import { findSheet, locateTable, text } from './table'
import type { RawReport } from './types'

/**
 * Maestro de FCP (T030): hoja `Lista (no borrar)` con código, Manager PF, PF, Zona y SDS Associate.
 * No trae el nombre de la FCP: la app identifica a cada FCP por su código.
 */

export type FcpMaster = {
  code: string
  name: string
  managerPf: string
  pf: string
  zona: string
  sds: string
}

export type MasterListResult =
  { ok: true; fcps: Map<string, FcpMaster> } | { ok: false; error: string }

const REQUIRED = [COL.master.fcp, COL.master.pf, COL.master.zona, COL.master.sds]

export function readMasterList(raw: RawReport): MasterListResult {
  const sheet = findSheet(raw, SHEETS.lista)
  if (!sheet) return { ok: false, error: `Falta la hoja "${SHEETS.lista}" (maestro de FCP).` }

  const located = locateTable(sheet, REQUIRED)
  if ('missing' in located) {
    return {
      ok: false,
      error: `En "${SHEETS.lista}" faltan las columnas: ${located.missing.join(', ')}.`
    }
  }

  const fcps = new Map<string, FcpMaster>()
  for (const row of located.table.rows) {
    const code = text(row, COL.master.fcp).toUpperCase()
    if (!code || fcps.has(code)) continue
    fcps.set(code, {
      code,
      name: '',
      managerPf: text(row, COL.master.managerPf),
      pf: text(row, COL.master.pf),
      zona: text(row, COL.master.zona),
      sds: text(row, COL.master.sds)
    })
  }
  return { ok: true, fcps }
}
