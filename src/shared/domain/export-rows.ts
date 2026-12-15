import { INDICATOR_IDS, INDICATOR_LABELS } from './indicator-ids'
import type { AppState, IndicatorId, Pending } from './types'

/**
 * Filas para exportar a Excel (US9, T070). Puro: el main solo arma el .xlsx.
 * - "Pendientes": los fuera de zona de las FCP e indicadores elegidos (sin nombres: solo ID).
 * - "Avance": por FCP, el último aviso y cuánto se resolvió después.
 */

export type ExportFilter = { fcpCodes: string[] | 'all'; indicators: IndicatorId[] | 'all' }
export type Row = Record<string, string | number>

const UNIT: Record<'days' | 'months', string> = { days: 'días', months: 'meses' }

/** 'aaaa-mm-dd' de una fecha ISO, en la hora local de la PC. */
const localDay = (iso: string): string => {
  const d = new Date(iso)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function pendingRows(state: AppState, pendings: Pending[], filter: ExportFilter): Row[] {
  const codes = filter.fcpCodes === 'all' ? null : new Set(filter.fcpCodes)
  const indicators = new Set<IndicatorId>(
    filter.indicators === 'all' ? state.settings.enabledIndicators : filter.indicators
  )
  const fcps = new Map(state.fcps.map((f) => [f.code, f]))
  const order = new Map(INDICATOR_IDS.map((id, i) => [id, i]))
  return pendings
    .filter((p) => p.outOfZone && indicators.has(p.indicatorId) && (!codes || codes.has(p.fcpCode)))
    .sort(
      (a, b) =>
        a.fcpCode.localeCompare(b.fcpCode) ||
        order.get(a.indicatorId)! - order.get(b.indicatorId)! ||
        (b.delay?.value ?? 0) - (a.delay?.value ?? 0)
    )
    .map((p) => {
      const f = fcps.get(p.fcpCode)
      return {
        FCP: p.fcpCode,
        PF: f?.pf ?? '',
        SDS: f?.sds ?? '',
        Zona: f?.zona ?? '',
        Indicador: INDICATOR_LABELS[p.indicatorId].label,
        'ID participante': p.participantId ?? '(a nivel FCP)',
        Atraso: p.delay?.value ?? '',
        Unidad: p.delay ? UNIT[p.delay.unit] : '',
        'Atraso excesivo': p.severe ? 'Sí' : 'No'
      }
    })
}

export function progressRows(state: AppState, filter: ExportFilter): Row[] {
  const codes = filter.fcpCodes === 'all' ? null : new Set(filter.fcpCodes)
  return state.fcps
    .filter((f) => f.lastNotice && (!codes || codes.has(f.code)))
    .map((f) => {
      const p = f.progress
      const measured = p?.status === 'measured' ? p : null
      return {
        FCP: f.code,
        'Fuera de zona ahora': f.total,
        'Último aviso': f.lastNotice ? localDay(f.lastNotice.at) : '',
        Avisó: f.lastNotice?.byName ?? '',
        Estado: !p ? '' : measured ? 'Medido' : 'Esperando el próximo reporte',
        'Casos al avisar': p?.baseline ?? '',
        Resueltos: measured ? measured.resolved : '',
        '% resuelto': measured ? Math.round(measured.ratio * 100) : ''
      }
    })
}
