import { PARTICIPANT_TEMPLATE_BODY } from './defaults'
import { INDICATOR_IDS, INDICATOR_LABELS } from './indicator-ids'
import type { Contact } from './notices'
import { normalizePhone } from './phone'
import { renderTemplate } from './template'
import type { AppEvent, AppState, IndicatorId, Pending, Snapshot, Template } from './types'

/**
 * Armar un aviso (T047, plan §3.1 "Enviar aviso"). Puro: recibe el estado y el snapshot,
 * devuelve el mensaje, el número listo para WhatsApp y la advertencia de aviso reciente.
 */

export type NoticePhoto = Extract<AppEvent, { type: 'notice_sent' }>['photo']

export type NoticePreview = {
  fcpCode: string
  /** Aviso por participante (FR-124); `null` = aviso por FCP. */
  participantId: string | null
  templateId: string
  message: string
  contact: Contact | null
  /** Número listo para WhatsApp; `null` si falta o no es válido (ver `phoneProblem`). */
  phone: string | null
  phoneProblem: string | null
  /**
   * Aviso no anulado dentro de `recentNoticeWarningDays` (con ±5 min de tolerancia de reloj): de la
   * FCP, o de ese participante si es un aviso por participante.
   */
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

// ── Aviso por participante (FR-124) ─────────────────────────────────────────

const MAX_ITEMS = 5

/** "14 de agosto"; si no es el año del reporte, "12 de enero de 2025". */
export function formatNoticeDate(iso: string, cutoff: string): string {
  const sameYear = iso.slice(0, 4) === cutoff.slice(0, 4)
  return new Intl.DateTimeFormat('es-PE', {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC'
  }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`
const addDays = (iso: string, days: number): string =>
  new Date(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const valueOf = (p: Pending): number => p.delay?.value ?? 0

/** "Cumpleaños"; si el subtipo es "General" o falta, el tipo ("Familia de Niño Patrocinado"). */
const giftKind = (p: Pending): string => {
  const sub = p.extra?.giftSubType?.trim()
  return sub && !/^general$/i.test(sub) ? sub : (p.extra?.giftType?.trim() ?? '')
}

/** "2 en atraso, 1 por vencer" / "1 por vencer". */
const tally = (late: number, due: number): string =>
  late > 0 ? `${late} en atraso${due > 0 ? `, ${due} por vencer` : ''}` : `${due} por vencer`

/** Hasta 5 líneas "   – …" y, si hay más, "   – y N más". */
const subLines = (items: Pending[], line: (p: Pending) => string): string[] => {
  const shown = items.slice(0, MAX_ITEMS).map((p) => `   – ${line(p)}`)
  return items.length > MAX_ITEMS ? [...shown, `   – y ${items.length - MAX_ITEMS} más`] : shown
}

function describeIndicator(
  id: IndicatorId,
  late: Pending[],
  due: Pending[],
  cutoff: string
): string {
  const all = [...late, ...due]
  const first = all[0]
  switch (id) {
    case 'cartas_relacionales':
    case 'cartas_presentacion': {
      const letter = (p: Pending): string => {
        const card = p.extra?.letterId ? `Carta ${p.extra.letterId}` : 'Carta'
        const date = formatNoticeDate(p.extra?.dueDate ?? addDays(cutoff, -valueOf(p)), cutoff)
        if (p.outOfZone) {
          return `${card}: venció el ${date} (${plural(valueOf(p), 'día', 'días')} de atraso)`
        }
        return valueOf(p) === 0 ? `${card}: vence hoy` : `${card}: vence el ${date}`
      }
      const head = `• ${INDICATOR_LABELS[id].label}: ${tally(late.length, due.length)}`
      return [head, ...subLines(all, letter)].join('\n')
    }
    case 'no_escriben':
      return `• No escribe hace ${plural(valueOf(first), 'mes', 'meses')}${first.outOfZone ? '' : ' (por vencer)'}`
    case 'act_patrocinados':
    case 'act_no_patrocinados': {
      const label = first.outOfZone ? 'Actualización' : 'Actualización por vencer'
      const months = plural(valueOf(first), 'mes', 'meses')
      const review = first.extra?.lastReviewDate
      if (!review) return `• ${label}: ${months} desde la última revisión`
      const severe = first.outOfZone && first.severe ? ', atraso excesivo' : ''
      return `• ${label}: última revisión el ${formatNoticeDate(review, cutoff)} (${months}${severe})`
    }
    case 'regalos': {
      const open = (p: Pending): string => `abierto hace ${plural(valueOf(p), 'día', 'días')}`
      if (all.length === 1) {
        const kind = giftKind(first)
        return `• Regalo${first.outOfZone ? '' : ' por vencer'}: ${open(first)}${kind ? ` (${kind})` : ''}`
      }
      const gift = (p: Pending): string =>
        `${giftKind(p) || 'Regalo'}: ${open(p)}${p.outOfZone ? '' : ' (por vencer)'}`
      return [`• Regalos: ${tally(late.length, due.length)}`, ...subLines(all, gift)].join('\n')
    }
  }
}

export type ParticipantNotice = {
  /** Una línea (o bloque) por indicador: primero lo atrasado, luego lo por vencer. */
  lines: string
  /** Casos del participante que menciona el mensaje (atrasados y por vencer). */
  cases: number
  /** Casos atrasados por indicador (para `{detalle}` y `{total}`). */
  late: Partial<Record<IndicatorId, number>>
}

/** Pendientes de UN participante con su dato clave, para el aviso por participante (FR-124). */
export function participantNoticeLines(
  snapshot: Pick<Snapshot, 'pendings'>,
  fcpCode: string,
  participantId: string,
  opts: { enabled: readonly IndicatorId[]; cutoff: string }
): ParticipantNotice {
  const enabled = new Set(opts.enabled)
  const mine = snapshot.pendings.filter(
    (p) => p.fcpCode === fcpCode && p.participantId === participantId && enabled.has(p.indicatorId)
  )
  const worstFirst = (a: Pending, b: Pending): number => valueOf(b) - valueOf(a)
  const blocks: { late: boolean; text: string }[] = []
  const late: Partial<Record<IndicatorId, number>> = {}
  for (const id of INDICATOR_IDS) {
    const items = mine.filter((p) => p.indicatorId === id)
    if (items.length === 0) continue
    const overdue = items.filter((p) => p.outOfZone).sort(worstFirst)
    const due = items.filter((p) => !p.outOfZone).sort(worstFirst)
    if (overdue.length > 0) late[id] = overdue.length
    blocks.push({
      late: overdue.length > 0,
      text: describeIndicator(id, overdue, due, opts.cutoff)
    })
  }
  const ordered = [...blocks.filter((b) => b.late), ...blocks.filter((b) => !b.late)]
  return { lines: ordered.map((b) => b.text).join('\n'), cases: mine.length, late }
}

/**
 * Foto de atrasos al momento del aviso (para medir el avance después, US4): de la FCP o, en un aviso
 * por participante, solo de ese participante.
 */
export function buildPhoto(
  snapshot: Snapshot,
  fcpCode: string,
  participantId?: string
): NoticePhoto {
  const keys: string[] = []
  const fcpLevel: NoticePhoto['fcpLevel'] = {}
  for (const p of snapshot.pendings) {
    if (!p.outOfZone || p.fcpCode !== fcpCode) continue
    if (participantId && p.participantId !== participantId) continue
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
  /** Participantes elegidos en el detalle (aviso por FCP). */
  participantIds?: string[]
  /** Aviso por participante (FR-124), desde la vista por participante. */
  participantId?: string
  now: string
}): NoticePreview | null {
  const { state, fcpCode, now } = input
  const fcp = state.fcps.find((f) => f.code === fcpCode)
  if (!fcp) return null

  const forParticipant = input.participantId ?? null
  const sameKind = (t: Template): boolean =>
    forParticipant ? t.kind === 'participant' : t.kind !== 'participant'
  const candidates = state.templates.filter(sameKind)
  const template =
    candidates.find((t) => t.id === input.templateId) ??
    candidates.find((t) => t.isDefault) ??
    candidates[0]
  const cutoff = (state.current?.cutoffDate ?? state.current?.loadedAt ?? now).slice(0, 10)

  let counts: Partial<Record<IndicatorId, number>> = {}
  let cases: number
  let more: Record<string, string> | undefined
  if (forParticipant) {
    if (!input.snapshot) return null
    const mine = participantNoticeLines(input.snapshot, fcpCode, forParticipant, {
      enabled: state.settings.enabledIndicators,
      cutoff
    })
    if (mine.cases === 0) return null
    counts = mine.late
    cases = mine.cases
    more = { participante: forParticipant, pendientes_participante: mine.lines }
  } else {
    const enabled = new Set(state.settings.enabledIndicators)
    for (const id of INDICATOR_IDS) {
      if (enabled.has(id) && fcp.outOfZone[id]) counts[id] = fcp.outOfZone[id]
    }
    cases = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0)
  }

  // Aviso por FCP: los participantes elegidos en el detalle van debajo de {detalle}, salvo que la
  // plantilla use {participantes}.
  const people =
    !forParticipant && input.snapshot && input.participantIds?.length
      ? participantLines(input.snapshot, fcpCode, input.participantIds)
      : ''
  let body = template?.body ?? (forParticipant ? PARTICIPANT_TEMPLATE_BODY : '{detalle}')
  if (people && !body.includes('{participantes}')) {
    body = body.includes('{detalle}')
      ? body.replace('{detalle}', '{detalle}\nParticipantes:\n{participantes}')
      : `${body}\n\nParticipantes:\n{participantes}`
  }
  const rendered = renderTemplate(body, {
    contacto: fcp.contact?.name || 'equipo',
    fcp: fcp.code,
    zona: fcp.zona,
    fecha_reporte: state.current
      ? formatReportDate(state.current.cutoffDate ?? state.current.loadedAt)
      : '',
    usuario: state.me.displayName,
    counts,
    more
  })
  const message = people
    ? rendered.replaceAll('{participantes}', people)
    : rendered.replace(/\n?\{participantes\}/g, '')

  const phone = fcp.contact ? normalizePhone(fcp.contact.phone, state.settings.countryCode) : null
  const windowMs = state.settings.recentNoticeWarningDays * DAY_MS
  const last = forParticipant
    ? (state.notices.find(
        (n) => !n.voided && n.fcpCode === fcpCode && n.participantId === forParticipant
      ) ?? null)
    : fcp.lastNotice
  const recent =
    last && windowMs > 0 && Date.parse(now) - Date.parse(last.at) < windowMs + CLOCK_TOLERANCE_MS
      ? { at: last.at, byName: last.byName }
      : null

  return {
    fcpCode,
    participantId: forParticipant,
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
    cases
  }
}
