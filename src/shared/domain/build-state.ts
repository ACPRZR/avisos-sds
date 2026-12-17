import { compareEvents } from './event-order'
import {
  buildNoticeViews,
  daysBetween,
  displayNameOf,
  lastNoticeByFcp,
  resolveContacts
} from './notices'
import { compareReports, computeNoticeProgress } from './progress'
import { isBelowMinVersion } from './version'
import type {
  AppEvent,
  AppState,
  FcpDirectoryEntry,
  FcpSummary,
  Identity,
  KnownUser,
  Manifest,
  NoteView,
  Pending,
  Profile,
  ReportMeta,
  Role,
  Settings,
  Template,
  UserEntry
} from './types'

/**
 * Estado derivado (plan §6.3). Función pura: recibe todo lo leído del disco y devuelve el AppState.
 * Incluye identidad, rol, perfil, reportes, configuración, sincronización y (Fase 5) avisos y contactos.
 */

export type BuildStateInput = {
  identity: Identity
  localDisplayName: string | null
  appVersion: string
  manifest: Manifest
  settings: Settings
  templates: Template[]
  users: UserEntry[]
  reports: ReportMeta[]
  events: AppEvent[]
  fcpDirectory: FcpDirectoryEntry[]
  /** Pendientes del reporte actual ([] si no hay reporte). */
  pendings: Pending[]
  sync: { lastDataChangeAt: string | null; conflicts: string[]; skippedLines: number }
  /** Momento de la reconstrucción (ISO): para los días desde el último aviso. */
  now: string
  /** Pendientes del reporte anterior (para el avance entre reportes, US4). */
  previous?: { reportId: string; pendings: Pending[] } | null
  /** Versión de templates.json y users.json (la de settings viene en `settings.rev`). */
  revs?: { templates: number; users: number }
  prefs?: Partial<AppState['prefs']>
}

/**
 * Resumen por FCP (T037): casos fuera de zona por indicador. Incluye todas las FCP del maestro
 * (también las que están en zona, para la lista de FCP) y las que solo aparecen en los pendientes.
 * La urgencia NO se calcula aquí: depende de lo visible (área + filtro) y la calcula la vista.
 */
export function summarizeFcps(directory: FcpDirectoryEntry[], pendings: Pending[]): FcpSummary[] {
  const byCode = new Map<string, FcpSummary>()
  const ensure = (code: string, entry?: FcpDirectoryEntry): FcpSummary => {
    let s = byCode.get(code)
    if (!s) {
      s = {
        code,
        pf: entry?.pf ?? '',
        sds: entry?.sds ?? '',
        zona: entry?.zona ?? '',
        outOfZone: {},
        total: 0,
        contact: null,
        contactHistory: [],
        notes: [],
        lastNotice: null,
        progress: null,
        daysSinceNotice: null
      }
      byCode.set(code, s)
    }
    return s
  }
  for (const entry of directory) ensure(entry.code, entry)
  for (const p of pendings) {
    if (!p.outOfZone) continue
    const s = ensure(p.fcpCode)
    s.outOfZone[p.indicatorId] = (s.outOfZone[p.indicatorId] ?? 0) + 1
    s.total++
  }
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code))
}

export { compareEvents } from './event-order'

/** Rol según `users.json`. Quien no aparece, o está inactivo, es gestor (plan §5). */
export function resolveRole(users: UserEntry[], username: string): Role {
  const entry = users.find((u) => u.username === username && u.active)
  return entry?.role ?? 'gestor'
}

/** Nombre visible más reciente de cada persona según sus `profile_updated`. */
export function profileNames(events: AppEvent[]): Map<string, string> {
  const latest = new Map<string, Extract<AppEvent, { type: 'profile_updated' }>>()
  for (const e of events) {
    if (e.type !== 'profile_updated') continue
    const prev = latest.get(e.by)
    if (!prev || compareEvents(e, prev) > 0) latest.set(e.by, e)
  }
  return new Map([...latest].map(([user, e]) => [user, e.displayName]))
}

/** Último `profile_updated` de la persona, en cualquier PC (FR-102: gana el más reciente). */
export function resolveProfile(events: AppEvent[], username: string): Profile | null {
  let latest: Extract<AppEvent, { type: 'profile_updated' }> | null = null
  for (const e of events) {
    if (e.type !== 'profile_updated' || e.by !== username) continue
    if (!latest || compareEvents(e, latest) > 0) latest = e
  }
  return latest ? { displayName: latest.displayName, areaFcpCodes: latest.areaFcpCodes } : null
}

/** Reportes del más reciente al más antiguo. */
export function sortReports(reports: ReportMeta[]): ReportMeta[] {
  return [...reports].sort((a, b) => {
    const diff = Date.parse(b.loadedAt) - Date.parse(a.loadedAt)
    if (diff !== 0) return diff
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
  })
}

/** Notas por FCP (T059), de la más reciente a la más antigua; máximo 50 por FCP. */
function notesByFcp(
  events: AppEvent[],
  nameOf: (username: string) => string
): Map<string, NoteView[]> {
  const out = new Map<string, NoteView[]>()
  for (const e of [...events].sort((a, b) => compareEvents(b, a))) {
    if (e.type !== 'note_added') continue
    const list = out.get(e.fcpCode) ?? []
    if (list.length < 50)
      list.push({ id: e.id, at: e.at, by: e.by, byName: nameOf(e.by), text: e.text })
    out.set(e.fcpCode, list)
  }
  return out
}

/** Personas que aparecen en users.json o en los eventos, con su última actividad (US8). */
function knownUsers(
  events: AppEvent[],
  users: UserEntry[],
  nameOf: (username: string) => string
): KnownUser[] {
  const last = new Map<string, string | null>(users.map((u) => [u.username, null]))
  for (const e of events) {
    const prev = last.get(e.by)
    if (!prev || Date.parse(e.at) > Date.parse(prev)) last.set(e.by, e.at)
  }
  return [...last]
    .map(([username, lastSeenAt]) => ({ username, displayName: nameOf(username), lastSeenAt }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
}

export function buildState(input: BuildStateInput): AppState {
  const { identity, users } = input
  const profile = resolveProfile(input.events, identity.username)
  const userEntry = users.find((u) => u.username === identity.username)
  const reports = sortReports(input.reports)
  const roleOf = (username: string): Role => resolveRole(users, username)

  const names = profileNames(input.events)
  const nameOf = (username: string): string => names.get(username) ?? displayNameOf(users, username)

  // Avisos (T046): incluye los anulados; el último aviso de cada FCP no cuenta los anulados.
  const notices = buildNoticeViews(input.events, users, roleOf, names)
  // Avance (T061): la foto completa está en el evento; se compara con el reporte actual.
  const photos = new Map<string, Extract<AppEvent, { type: 'notice_sent' }>['photo']>()
  for (const e of input.events) if (e.type === 'notice_sent') photos.set(e.id, e.photo)
  const later = reports[0] ? { reportId: reports[0].id, pendings: input.pendings } : null
  const notes = notesByFcp(input.events, nameOf)
  const lastNotices = lastNoticeByFcp(notices)
  const contacts = resolveContacts(input.events)
  const fcps = summarizeFcps(input.fcpDirectory, input.pendings).map((f): FcpSummary => {
    const last = lastNotices.get(f.code)
    return {
      ...f,
      contact: contacts.get(f.code)?.current ?? null,
      contactHistory: (contacts.get(f.code)?.history ?? []).slice(0, 10),
      notes: notes.get(f.code) ?? [],
      lastNotice: last ? { id: last.id, at: last.at, by: last.by, byName: last.byName } : null,
      progress:
        last && photos.has(last.id)
          ? computeNoticeProgress(
              { id: last.id, fcpCode: f.code, photo: photos.get(last.id)! },
              later
            )
          : null,
      // Los relojes de las PCs difieren: un aviso "del futuro" cuenta como de hoy.
      daysSinceNotice: last ? Math.max(0, daysBetween(last.at, input.now)) : null
    }
  })

  return {
    me: {
      username: identity.username,
      machine: identity.machine,
      displayName:
        profile?.displayName ??
        userEntry?.displayName ??
        input.localDisplayName ??
        identity.username,
      role: resolveRole(users, identity.username)
    },
    sync: {
      lastDataChangeAt: input.sync.lastDataChangeAt,
      conflicts: input.sync.conflicts,
      readOnly: isBelowMinVersion(input.appVersion, input.manifest.minAppVersion),
      appVersion: input.appVersion,
      minAppVersion: input.manifest.minAppVersion,
      skippedLines: input.sync.skippedLines
    },
    reports,
    current: reports[0] ?? null,
    previous: reports[1] ?? null,
    profile,
    fcpDirectory: input.fcpDirectory,
    fcps,
    notices,
    progress:
      input.previous && later && input.previous.reportId !== later.reportId
        ? compareReports(input.previous, later)
        : null,
    revs: {
      settings: input.settings.rev,
      templates: input.revs?.templates ?? 1,
      users: input.revs?.users ?? 1
    },
    knownUsers: knownUsers(input.events, users, nameOf),
    prefs: {
      reduceEffects: input.prefs?.reduceEffects ?? false,
      networkFolderMode: input.prefs?.networkFolderMode ?? false
    },
    settings: input.settings,
    templates: input.templates,
    users
  }
}
