import { compareEvents } from './event-order'
import type { AppEvent, Role, UserEntry } from './types'

/**
 * Avisos y contactos derivados de los eventos (T046, T056).
 * - Contacto de una FCP: gana el `contact_updated` más reciente (desempate por id); se guarda el historial.
 * - Un aviso anulado sigue visible pero no cuenta. Solo vale la anulación de su autor o de un admin.
 */

type NoticeSent = Extract<AppEvent, { type: 'notice_sent' }>
type ContactUpdated = Extract<AppEvent, { type: 'contact_updated' }>

export type Contact = { name: string; phone: string; updatedAt: string; updatedBy: string }

export type NoticeView = {
  id: string
  at: string
  by: string
  byName: string
  machine: string
  fcpCode: string
  /** Aviso por participante (FR-124); `null` = aviso por FCP. */
  participantId: string | null
  phone: string
  templateId: string
  message: string
  /** Resumen de la foto de atrasos: la lista completa queda en el evento (para el Avance). */
  photo: { reportId: string; cases: number }
  voided: { at: string; by: string; byName: string; reason: string } | null
}

export function displayNameOf(users: UserEntry[], username: string, fallback?: string): string {
  return users.find((u) => u.username === username)?.displayName ?? fallback ?? username
}

/** Contacto vigente y su historial por FCP (gana el más reciente). */
export function resolveContacts(
  events: AppEvent[]
): Map<string, { current: Contact; history: Contact[] }> {
  const byFcp = new Map<string, ContactUpdated[]>()
  for (const e of events) {
    if (e.type !== 'contact_updated') continue
    const list = byFcp.get(e.fcpCode) ?? []
    list.push(e)
    byFcp.set(e.fcpCode, list)
  }
  const out = new Map<string, { current: Contact; history: Contact[] }>()
  for (const [code, list] of byFcp) {
    const sorted = [...list].sort(compareEvents)
    const history = sorted.map((e) => ({
      name: e.contactName,
      phone: e.phone,
      updatedAt: e.at,
      updatedBy: e.by
    }))
    out.set(code, { current: history[history.length - 1], history: history.reverse() })
  }
  return out
}

/** Todos los avisos, del más reciente al más antiguo, con su anulación válida (si la hay). */
export function buildNoticeViews(
  events: AppEvent[],
  users: UserEntry[],
  roleOf: (username: string) => Role,
  profileNames: Map<string, string> = new Map()
): NoticeView[] {
  const name = (u: string): string => profileNames.get(u) ?? displayNameOf(users, u)
  const sent = new Map<string, NoticeSent>()
  for (const e of events) if (e.type === 'notice_sent') sent.set(e.id, e)

  const voids = new Map<string, NoticeView['voided']>()
  for (const e of [...events].sort(compareEvents)) {
    if (e.type !== 'notice_voided') continue
    const notice = sent.get(e.noticeId)
    if (!notice || voids.has(e.noticeId)) continue
    // Solo el autor del aviso o un admin pueden anularlo (plan §6.2); si no, se ignora.
    if (e.by !== notice.by && roleOf(e.by) !== 'admin') continue
    voids.set(e.noticeId, { at: e.at, by: e.by, byName: name(e.by), reason: e.reason })
  }

  return [...sent.values()]
    .sort((a, b) => compareEvents(b, a))
    .map((n) => ({
      id: n.id,
      at: n.at,
      by: n.by,
      byName: name(n.by),
      machine: n.machine,
      fcpCode: n.fcpCode,
      participantId: n.participantId ?? null,
      phone: n.phone,
      templateId: n.templateId,
      message: n.message,
      photo: {
        reportId: n.photo.reportId,
        cases:
          n.photo.keys.length + Object.values(n.photo.fcpLevel).reduce((s, v) => s + (v ?? 0), 0)
      },
      voided: voids.get(n.id) ?? null
    }))
}

/** Último aviso NO anulado por FCP. Los avisos por participante (FR-124) no cuentan aquí. */
export function lastNoticeByFcp(notices: NoticeView[]): Map<string, NoticeView> {
  const out = new Map<string, NoticeView>()
  for (const n of notices) {
    if (!n.voided && !n.participantId && !out.has(n.fcpCode)) out.set(n.fcpCode, n)
  }
  return out
}

/** Días completos entre dos fechas ISO. */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.floor((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000)
}
