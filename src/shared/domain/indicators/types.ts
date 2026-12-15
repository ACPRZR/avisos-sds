import type { EpochDay } from '../dates'
import type { IndicatorId, Pending, ZoneRule } from '../types'

/**
 * Formato neutro de los datos de origen (plan §3.2). Hoy lo arma `ExcelReportSource`;
 * mañana, una `DatabaseReportSource`. El dominio no sabe de dónde vienen.
 */
export type Cell = string | number | boolean | null

export type RawSheet = {
  name: string
  /** Filas tal cual, en orden. `firstRowNumber` es el número de fila (1 = primera) de `rows[0]`. */
  rows: Cell[][]
  firstRowNumber: number
}

export type RawReport = { source: 'excel' | 'database'; sheets: RawSheet[] }

/** Una tabla ya ubicada: fila de encabezados encontrada y celdas por nombre de columna normalizado. */
export type TableRow = { rowNumber: number; cells: Record<string, Cell> }
export type Table = { sheet: string; headerRowNumber: number; rows: TableRow[] }

export type ParseContext = { cutoffDay: EpochDay; rule: ZoneRule }

export type SkippedRow = { indicatorId: IndicatorId; sheet: string; row: number; reason: string }

/** Fila donde nuestro cálculo y la columna `Indicador` del Excel no coinciden. */
export type ExcelMismatch = {
  indicatorId: IndicatorId
  row: number
  fcpCode: string
  ours: boolean
  excel: boolean
}

export type ParseResult = {
  pendings: Pending[]
  skipped: SkippedRow[]
  mismatches: ExcelMismatch[]
  /** Filas que traían la columna `Indicador` para comparar. */
  excelCompared: number
}

export interface IndicatorDefinition {
  id: IndicatorId
  label: string
  shortLabel: string
  sheet: string
  level: 'participant' | 'fcp' | 'mixed'
  ruleKind: ZoneRule['kind']
  requiredColumns: readonly string[]
  parse(table: Table, ctx: ParseContext): ParseResult
}
