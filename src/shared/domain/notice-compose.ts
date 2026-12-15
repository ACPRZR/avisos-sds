import { INDICATOR_IDS, INDICATOR_LABELS } from './indicator-ids'
import type { Contact } from './notices'
import { normalizePhone } from './phone'
import { renderTemplate } from './template'
import type { AppEvent, AppState, IndicatorId, Snapshot } from './types'

/**
 * Armar un aviso (T047, plan §3.1 "Enviar aviso"). Puro: recibe el estado y el snapshot,
 * devuelve el mensaje, el número listo para WhatsApp y la advertencia de aviso reciente.
 */

export type NoticePhoto = Extract<AppEvent, { type: 'notice_sent' }>['photo']

export type NoticePreview = {
  fcpCode: string
  templateId: string
  message: string
  contact: Contact | null
  /** Número listo para WhatsApp; `null` si falta o no es válido (ver `phoneProblem`). */
  phone: string | null
  phoneProblem: string | null
  /** Aviso no anulado dentro de `recentNoticeWarningDays` (con ±5 min de tolerancia de reloj). */
  recent: { at: string; byName: string } | null
  /** Casos fuera de zona (indicadores activos) que el mensaje menciona. */
  cases: number
}

const CLOCK_TOLERANCE_MS = 5 * 60_000
const DAY_MS = 86_400_000

/** "14 de diciembre de 2026". Acepta `aaaa-mm-dd` (fecha de corte) o una fecha ISO completa. */
export function formatReportDate(value: string): string {
  const dayOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const date = new Date(dayOnly ? `${value}T00:00:00Z` : value)
  return new Intl.DateTimeFormat('es-PE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(dayOnly ? { timeZone: 'UTC' } : {})
  }).format(date)
}

/**
 * Líneas "• ID (indicadores)" de los participantes elegidos, en el orden elegido. Incluye también los
 * casos aún en zona, marcados "por vencer" (desde la vista por participante se puede avisar por ellos).
 */
export function participantLines(snapshot: Snapshot, fcpCode: string, ids: string[]): string {
  // Por participante e indicador: ¿algún caso atrasado? (si no, el caso está "por vencer").
  const byId = new Map<string, Map<IndicatorId, boolean>>()
  for (const p of snapshot.pendings) {
    if (p.fcpCode !== fcpCode || !p.participantId) continue
    const map = byId.get(p.participantId) ?? new Map<IndicatorId, boolean>()
    map.set(p.indicatorId, (map.get(p.indicatorId) ?? false) || p.outOfZone)
    byId.set(p.participantId, map)
  }
  return [...new Set(ids)]
    .filter((id) => byId.has(id))
    .map((id) => {
      const map = byId.get(id)!
      const labels = INDICATOR_IDS.filter((i) => map.has(i)).map(
        (i) => INDICATOR_LABELS[i].label + (map.get(i) ? '' : ' por vencer')
      )
      return `• ${id} (${labels.join(', ')})`
    })
    .join('\n')
}

/** Foto de atrasos de la FCP al momento del aviso (para medir el avance después, US4). */
export function buildPhoto(snapshot: Snapshot, fcpCode: string): NoticePhoto {
  const keys: string[] = []
  const fcpLevel: NoticePhoto['fcpLevel'] = {}
  for (const p of snapshot.pendings) {
    if (!p.outOfZone || p.fcpCode !== fcpCode) continue
    if (p.participantId) keys.push(`${p.indicatorId}|${p.participantId}`)
    else fcpLevel[p.indicatorId] = (fcpLevel[p.indicatorId] ?? 0) + 1
  }
  return { reportId: snapshot.reportId, keys, fcpLevel }
}

export function composeNotice(input: {
  state: AppState
  snapshot: Snapshot | null
  fcpCode: string
  templateId?: string
  participantIds?: string[]
  now: string
}): NoticePreview | null {
  const { state, fcpCode, now } = input
  const fcp = state.fcps.find((f) => f.code === fcpCode)
  if (!fcp) return null

  const template =
    state.templates.find((t) => t.id === input.templateId) ??
    state.templates.find((t) => t.isDefault) ??
    state.templates[0]
  const enabled = new Set(state.settings.enabledIndicators)
  const counts: Partial<Record<IndicatorId, number>> = {}
  for (const id of INDICATOR_IDS) {
    if (enabled.has(id) && fcp.outOfZone[id]) counts[id] = fcp.outOfZone[id]
  }

  // Participantes elegidos en el detalle: van debajo de {detalle}, salvo que la plantilla use {participantes}.
  const people =
    input.snapshot && input.participantIds?.length
      ? participantLines(input.snapshot, fcpCode, input.participantIds)
      : ''
  let body = template?.body ?? '{detalle}'
  if (people && !body.includes('{participantes}')) {
    body = body.includes('{detalle}')
      ? body.replace('{detalle}', '{detalle}\nParticipantes:\n{participantes}')
      : `${body}\n\nParticipantes:\n{participantes}`
  }
  const rendered = renderTemplate(body, {
    contacto: fcp.contact?.name || 'equipo',
    fcp: fcp.code,
    fecha_reporte: state.current
      ? formatReportDate(state.current.cutoffDate ?? state.current.loadedAt)
      : '',
    usuario: state.me.displayName,
    counts
  })
  const message = people
    ? rendered.replaceAll('{participantes}', people)
    : rendered.replace(/\n?\{participantes\}/g, '')

  const phone = fcp.contact ? normalizePhone(fcp.contact.phone, state.settings.countryCode) : null
  const windowMs = state.settings.recentNoticeWarningDays * DAY_MS
  const last = fcp.lastNotice
  const recent =
    last && windowMs > 0 && Date.parse(now) - Date.parse(last.at) < windowMs + CLOCK_TOLERANCE_MS
      ? { at: last.at, byName: last.byName }
      : null

  return {
    fcpCode,
    templateId: template?.id ?? '',
    message,
    contact: fcp.contact,
    phone: phone?.ok ? phone.phone : null,
    phoneProblem: !phone
      ? 'Esta FCP todavía no tiene número de contacto.'
      : phone.ok
        ? null
        : phone.reason,
    recent,
    cases: Object.values(counts).reduce((s, n) => s + (n ?? 0), 0)
  }
}
