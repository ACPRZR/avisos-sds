import * as XLSX from 'xlsx'
import type { Cell, RawReport, RawSheet } from '@shared/domain/indicators/types'

/**
 * Fuente de datos intercambiable (plan §3.2). Hoy: el Excel Reporte_Indicadores.
 * Mañana: una `DatabaseReportSource` que devuelva el mismo `RawReport`; nada más cambia.
 */
export interface ReportSource {
  readonly id: RawReport['source']
  load(input: Uint8Array): Promise<RawReport>
}

type XlsxCell = { t?: string; v?: unknown }

/** Valor crudo de una celda. Las fechas quedan como número de serie de Excel (no dependen de la zona horaria). */
function toCell(cell: XlsxCell | undefined): Cell {
  if (!cell || cell.t === 'e' || cell.t === 'z') return null // vacía o error (#N/A, #¡VALOR!…)
  const v = cell.v
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v
  if (v instanceof Date) {
    const pad = (n: number): string => String(n).padStart(2, '0')
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`
  }
  return null
}

/** Lee un .xlsx con SheetJS en modo denso y sin interpretar fechas. */
export function readWorkbook(data: Uint8Array): RawReport {
  const wb = XLSX.read(data, {
    type: 'buffer',
    dense: true,
    cellDates: false,
    cellHTML: false,
    cellText: false
  })
  const sheets: RawSheet[] = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name] as XLSX.WorkSheet & { '!data'?: (XlsxCell | undefined)[][] }
    const ref = ws['!ref']
    if (!ref || !ws['!data']) return { name, rows: [], firstRowNumber: 1 }
    const range = XLSX.utils.decode_range(ref)
    const rows: Cell[][] = []
    for (let r = range.s.r; r <= range.e.r; r++) {
      const source = ws['!data'][r] ?? []
      const row: Cell[] = []
      for (let c = range.s.c; c <= range.e.c; c++) row.push(toCell(source[c]))
      rows.push(row)
    }
    return { name, rows, firstRowNumber: range.s.r + 1 }
  })
  return { source: 'excel', sheets }
}

export class ExcelReportSource implements ReportSource {
  readonly id = 'excel' as const

  async load(input: Uint8Array): Promise<RawReport> {
    return readWorkbook(input)
  }
}
