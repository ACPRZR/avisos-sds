import { INDICATOR_IDS } from './indicator-ids'
import type { IndicatorId, Pending } from './types'

/**
 * Avance (US4, T060–T061). Puro.
 * - Avance de un aviso: compara su "foto" de atrasos con los pendientes fuera de zona de un
 *   reporte POSTERIOR. Por participante se cuenta por clave (`indicador|ID`); a nivel FCP
 *   (regalos de proyecto, sin ID) se cuenta por cantidad.
 * - Avance entre dos reportes: lo mismo, para todas las FCP, por indicador.
 */

export type Photo = {
  reportId: string
  keys: string[]
  fcpLevel: Partial<Record<IndicatorId, number>>
}

export type IndicatorProgress = { baseline: number; resolved: number }

export type NoticeProgress =
  | { status: 'waiting'; noticeId: string; baseline: number }
  | {
      status: 'measured'
      noticeId: string
      reportId: string
      baseline: number
      resolved: number
      /** resueltos / línea base (0–1). */
      ratio: number
      byIndicator: Partial<Record<IndicatorId, IndicatorProgress>>
    }

export type ReportProgress = {
  previousReportId: string
  currentReportId: string
  /** Fuera de zona en el reporte anterior. */
  before: number
  /** De esos, cuántos ya no están fuera de zona. */
  resolved: number
  /** Fuera de zona nuevos (no estaban antes). */
  added: number
  /** Fuera de zona ahora. */
  now: number
  ratio: number
  byIndicator: { id: IndicatorId; before: number; resolved: number; added: number; now: number }[]
}

export const pendingKey = (p: Pick<Pending, 'indicatorId' | 'participantId'>): string =>
  `${p.indicatorId}|${p.participantId}`

const indicatorOfKey = (key: string): IndicatorId => key.split('|')[0] as IndicatorId

/** Pendientes fuera de zona: claves por participante y cantidades a nivel FCP (por FCP e indicador). */
function outOfZone(pendings: Pending[]): { keys: Set<string>; fcpLevel: Map<string, number> } {
  const keys = new Set<string>()
  const fcpLevel = new Map<string, number>()
  for (const p of pendings) {
    if (!p.outOfZone) continue
    if (p.participantId) keys.add(pendingKey(p))
    else {
      const k = `${p.fcpCode}|${p.indicatorId}`
      fcpLevel.set(k, (fcpLevel.get(k) ?? 0) + 1)
    }
  }
  return { keys, fcpLevel }
}

/**
 * Avance de UN aviso. `later` = el reporte actual con los pendientes de ESA FCP.
 * Si no hay un reporte posterior al de la foto, queda "esperando el próximo reporte".
 */
export function computeNoticeProgress(
  notice: { id: string; fcpCode: string; photo: Photo },
  later: { reportId: string; pendings: Pending[] } | null
): NoticeProgress {
  const { photo } = notice
  const fcpBaseline = Object.values(photo.fcpLevel).reduce((n, v) => n + (v ?? 0), 0)
  const baseline = photo.keys.length + fcpBaseline
  if (!later || later.reportId === photo.reportId) {
    return { status: 'waiting', noticeId: notice.id, baseline }
  }

  const now = outOfZone(later.pendings.filter((p) => p.fcpCode === notice.fcpCode))
  const byIndicator: Partial<Record<IndicatorId, IndicatorProgress>> = {}
  const bump = (id: IndicatorId, base: number, res: number): void => {
    const cur = byIndicator[id] ?? { baseline: 0, resolved: 0 }
    byIndicator[id] = { baseline: cur.baseline + base, resolved: cur.resolved + res }
  }
  for (const key of photo.keys) bump(indicatorOfKey(key), 1, now.keys.has(key) ? 0 : 1)
  for (const id of INDICATOR_IDS) {
    const before = photo.fcpLevel[id] ?? 0
    if (before === 0) continue
    const after = now.fcpLevel.get(`${notice.fcpCode}|${id}`) ?? 0
    bump(id, before, Math.max(0, before - after))
  }
  const resolved = Object.values(byIndicator).reduce((n, v) => n + (v?.resolved ?? 0), 0)
  return {
    status: 'measured',
    noticeId: notice.id,
    reportId: later.reportId,
    baseline,
    resolved,
    ratio: baseline === 0 ? 1 : resolved / baseline,
    byIndicator
  }
}

/** Avance entre el reporte anterior y el actual, para todas las FCP. */
export function compareReports(
  previous: { reportId: string; pendings: Pending[] },
  current: { reportId: string; pendings: Pending[] }
): ReportProgress {
  const before = outOfZone(previous.pendings)
  const now = outOfZone(current.pendings)
  const rows = new Map(
    INDICATOR_IDS.map((id) => [id, { id, before: 0, resolved: 0, added: 0, now: 0 }])
  )
  for (const key of before.keys) {
    const r = rows.get(indicatorOfKey(key))!
    r.before++
    if (!now.keys.has(key)) r.resolved++
  }
  for (const key of now.keys) {
    const r = rows.get(indicatorOfKey(key))!
    r.now++
    if (!before.keys.has(key)) r.added++
  }
  for (const k of new Set([...before.fcpLevel.keys(), ...now.fcpLevel.keys()])) {
    const r = rows.get(k.split('|')[1] as IndicatorId)!
    const b = before.fcpLevel.get(k) ?? 0
    const n = now.fcpLevel.get(k) ?? 0
    r.before += b
    r.now += n
    r.resolved += Math.max(0, b - n)
    r.added += Math.max(0, n - b)
  }
  const byIndicator = [...rows.values()].filter((r) => r.before > 0 || r.now > 0)
  const sum = (f: (r: (typeof byIndicator)[number]) => number): number =>
    byIndicator.reduce((n, r) => n + f(r), 0)
  const b = sum((r) => r.before)
  const resolved = sum((r) => r.resolved)
  return {
    previousReportId: previous.reportId,
    currentReportId: current.reportId,
    before: b,
    resolved,
    added: sum((r) => r.added),
    now: sum((r) => r.now),
    ratio: b === 0 ? 1 : resolved / b,
    byIndicator
  }
}
