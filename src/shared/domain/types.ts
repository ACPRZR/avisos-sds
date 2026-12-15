import type { Contact, NoticeView } from './notices'
import type { z } from 'zod'
import type * as S from './schemas'

/**
 * Tipos del dominio. Los de archivos salen de los esquemas zod (una sola definición);
 * los derivados (AppState) se escriben a mano. Solo tipos: no agrega código al bundle.
 */

export type IndicatorId = z.infer<typeof S.IndicatorIdSchema>
export type Role = z.infer<typeof S.RoleSchema>
export type ZoneRule = z.infer<typeof S.ZoneRuleSchema>

export type Manifest = z.infer<typeof S.ManifestSchema>
export type Settings = z.infer<typeof S.SettingsSchema>
export type UserEntry = z.infer<typeof S.UserEntrySchema>
export type Users = z.infer<typeof S.UsersSchema>
export type Template = z.infer<typeof S.TemplateSchema>
export type Templates = z.infer<typeof S.TemplatesSchema>
export type ReportMeta = z.infer<typeof S.ReportMetaSchema>
export type Pending = z.infer<typeof S.PendingSchema>
export type Snapshot = z.infer<typeof S.SnapshotSchema>
export type AppEvent = z.infer<typeof S.AppEventSchema>
export type EventType = AppEvent['type']
export type LocalSettings = z.infer<typeof S.LocalSettingsSchema>

/** Quién escribe: usuario de Windows + PC, ya limpios (plan §5). */
export type Identity = { username: string; machine: string }

/** "Mi área": lista de códigos, todas, o [] = "elegir después". */
export type Area = string[] | 'all'
export type { Contact, NoticeView } from './notices'
export type Profile = { displayName: string; areaFcpCodes: Area }

/** FCP disponibles para elegir "Mi área" (código, PF, SDS, Zona del maestro). */
export type FcpDirectoryEntry = Snapshot['fcps'][number]

/** Resumen por FCP del reporte actual (plan §6.3, T037). La urgencia la calcula la vista. */
export type FcpSummary = {
  code: string
  pf: string
  sds: string
  zona: string
  outOfZone: Partial<Record<IndicatorId, number>>
  /** Total de casos fuera de zona. */
  total: number
  /** Contacto vigente (gana el cambio más reciente). */
  contact: Contact | null
  /** Último aviso no anulado. */
  lastNotice: { id: string; at: string; by: string; byName: string } | null
  daysSinceNotice: number | null
}

/** Estado derivado que el main envía al renderer (plan §6.3). Crece en cada fase. */
export type AppState = {
  me: { username: string; machine: string; displayName: string; role: Role }
  sync: {
    lastDataChangeAt: string | null
    conflicts: string[]
    readOnly: boolean
    appVersion: string
    minAppVersion: string
    skippedLines: number
  }
  reports: ReportMeta[] // ordenados por loadedAt desc
  current: ReportMeta | null
  previous: ReportMeta | null
  profile: Profile | null
  fcpDirectory: FcpDirectoryEntry[]
  fcps: FcpSummary[]
  /** Todos los avisos, del más reciente al más antiguo (los anulados van marcados). */
  notices: NoticeView[]
  settings: Settings
  templates: Template[]
  users: UserEntry[]
}
