import { toDay, type EpochDay } from '../dates'
import { normalizeText } from '../normalize'
import { COL, EXCEL_OUT_OF_ZONE } from './columns'
import type { Cell, RawReport, RawSheet, Table, TableRow } from './types'

/** Lectura de tablas (plan §7): encabezados detectados por nombre, no por posición. */

const HEADER_SCAN_ROWS = 15

export function findSheet(raw: RawReport, name: string): RawSheet | undefined {
  const wanted = normalizeText(name)
  return raw.sheets.find((s) => normalizeText(s.name) === wanted)
}

function headerKeys(row: Cell[]): string[] {
  return row.map((c) => (c === null ? '' : normalizeText(String(c))))
}

/**
 * Busca, en las primeras 15 filas, la que contiene TODAS las columnas requeridas.
 * Si no la encuentra, devuelve qué columnas faltan en la fila que más se parece.
 */
export function locateTable(
  sheet: RawSheet,
  required: readonly string[]
): { table: Table } | { missing: string[] } {
  const wanted = required.map(normalizeText)
  let best: { index: number; missing: string[] } | null = null

  for (let i = 0; i < Math.min(HEADER_SCAN_ROWS, sheet.rows.length); i++) {
    const keys = headerKeys(sheet.rows[i])
    const missing = required.filter((_, k) => !keys.includes(wanted[k]))
    if (!best || missing.length < best.missing.length) best = { index: i, missing }
    if (missing.length === 0) break
  }

  if (!best || best.missing.length > 0) return { missing: best?.missing ?? [...required] }

  const keys = headerKeys(sheet.rows[best.index])
  const rows: TableRow[] = []
  for (let r = best.index + 1; r < sheet.rows.length; r++) {
    const row = sheet.rows[r]
    if (!row.some((c) => c !== null && String(c).trim() !== '')) continue
    const cells: Record<string, Cell> = {}
    keys.forEach((key, c) => {
      if (key && !(key in cells)) cells[key] = row[c] ?? null
    })
    rows.push({ rowNumber: sheet.firstRowNumber + r, cells })
  }
  return { table: { sheet: sheet.name, headerRowNumber: sheet.firstRowNumber + best.index, rows } }
}

function get(row: TableRow, column: string): Cell {
  return row.cells[normalizeText(column)] ?? null
}

/** Texto de la celda, sin espacios a los lados ('' si está vacía). Los números se convierten a texto. */
export function text(row: TableRow, column: string): string {
  const v = get(row, column)
  if (v === null) return ''
  if (typeof v === 'number' && Number.isInteger(v)) return String(v)
  return String(v).trim()
}

export function num(row: TableRow, column: string): number | null {
  const v = get(row, column)
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.trim().replace(',', '.'))
    return Number.isFinite(n) ? n : null
  }
  return null
}

export function day(row: TableRow, column: string): EpochDay | null {
  return toDay(get(row, column))
}

/** ¿El Excel marcó esta fila como fuera de zona? `null` si la columna `Indicador` viene vacía. */
export function excelSaysOutOfZone(row: TableRow): boolean | null {
  const v = normalizeText(text(row, COL.indicador))
  return v ? EXCEL_OUT_OF_ZONE.has(v) : null
}
