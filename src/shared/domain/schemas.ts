import { z } from 'zod'
import { INDICATOR_IDS } from './indicator-ids'
import { REPORT_ID_RE } from './ids'

/**
 * Esquemas zod de todo lo que se lee o escribe en la carpeta compartida (plan §6.1–6.2)
 * y del archivo local de cada PC (plan §4.4). Todo registro lleva `v: 1`.
 */

export const IndicatorIdSchema = z.enum(INDICATOR_IDS)

/** Fecha ISO en UTC (`new Date().toISOString()`). */
const isoDate = z.iso.datetime()

/** Usuario o PC ya limpios para usarse como nombre de carpeta (plan §5). */
export const SafeNameSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9._-]+$/)

const versionSchema = z.string().regex(/^\d+\.\d+\.\d+$/)
export const DisplayNameSchema = z.string().trim().min(1).max(60)
export const FcpCodeSchema = z.string().trim().min(1).max(20)
export const ReportIdSchema = z.string().regex(REPORT_ID_RE)

// ── manifest.json ────────────────────────────────────────────────────────
export const ManifestSchema = z.object({
  v: z.literal(1),
  schemaVersion: z.literal(1),
  minAppVersion: versionSchema,
  createdAt: isoDate,
  createdBy: SafeNameSchema
})

// ── config/* (solo admin) ────────────────────────────────────────────────
const configBase = {
  v: z.literal(1),
  rev: z.number().int().min(1),
  updatedBy: SafeNameSchema,
  updatedAt: isoDate
}

const days = z.number().int().min(0).max(3650)
const months = z.number().int().min(0).max(600)

/** Reglas de zona: replican la columna `Indicador` del Excel (spec §6.1). */
export const ZoneRuleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('months_gt'), limit: months }),
  z.object({ kind: z.literal('letter_overdue'), graceAllowedDays: days, graceOtherDays: days }),
  z.object({ kind: z.literal('months_since_review'), limit: months, severeLimit: months }),
  z.object({ kind: z.literal('days_open_gt'), limit: days })
])

const weight = z.number().min(0).max(1)

export const SettingsSchema = z.object({
  ...configBase,
  countryCode: z.string().regex(/^\d{1,4}$/),
  // Parcial: si se agrega un indicador nuevo, una configuración vieja sigue siendo válida.
  zones: z.partialRecord(IndicatorIdSchema, ZoneRuleSchema),
  urgency: z.object({ weightBreadth: weight, weightVolume: weight, minIntensity: weight }),
  recentNoticeWarningDays: z.number().int().min(0).max(365),
  enabledIndicators: z.array(IndicatorIdSchema)
})

export const RoleSchema = z.enum(['admin', 'gestor'])

export const UserEntrySchema = z.object({
  username: SafeNameSchema,
  displayName: DisplayNameSchema,
  role: RoleSchema,
  active: z.boolean()
})

export const UsersSchema = z.object({ ...configBase, users: z.array(UserEntrySchema) })

export const TemplateSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(80),
  body: z.string().min(1).max(4000),
  isDefault: z.boolean(),
  /** "participant" = aviso por participante (FR-124); sin valor = aviso por FCP. */
  kind: z.literal('participant').optional()
})

export const TemplatesSchema = z.object({ ...configBase, templates: z.array(TemplateSchema) })

// ── reports/<id>/* (solo admin, nunca se modifican) ──────────────────────
const count = z.number().int().min(0)

export const ReportMetaSchema = z.object({
  v: z.literal(1),
  id: ReportIdSchema,
  loadedAt: isoDate,
  loadedBy: SafeNameSchema,
  sourceFileName: z.string().min(1).max(260),
  countsByIndicator: z.partialRecord(IndicatorIdSchema, count),
  fcpCount: count,
  skippedRows: count,
  // v0.5 (Fase 3): opcionales para no invalidar reportes anteriores.
  /** Fecha de corte con la que se evaluaron las zonas (aaaa-mm-dd). */
  cutoffDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  outOfZoneByIndicator: z.partialRecord(IndicatorIdSchema, count).optional(),
  source: z.enum(['excel', 'database']).optional()
})

export const PendingSchema = z.object({
  indicatorId: IndicatorIdSchema,
  fcpCode: FcpCodeSchema,
  participantId: z.string().min(1).nullable(), // null = pendiente a nivel FCP (Project Gifts)
  outOfZone: z.boolean(),
  delay: z.object({ value: z.number(), unit: z.enum(['days', 'months']) }).optional(),
  severe: z.boolean().optional(),
  extra: z.record(z.string(), z.string()).optional() // solo columnas del detalle (spec §6.2)
})

export const SnapshotSchema = z.object({
  v: z.literal(1),
  reportId: ReportIdSchema,
  // Maestro de FCP (`Lista (no borrar)`): PF, SDS y Zona sirven para los atajos de "Mi área" (FR-100).
  fcps: z.array(
    z.object({
      code: FcpCodeSchema,
      name: z.string(),
      managerPf: z.string().optional(),
      pf: z.string().optional(),
      zona: z.string().optional(),
      sds: z.string().optional()
    })
  ),
  pendings: z.array(PendingSchema)
})

// ── events/<usuario>@<pc>/<AAAA-MM>.jsonl (un solo escritor) ──────────────
const eventBase = {
  v: z.literal(1),
  id: z.uuid(),
  at: isoDate,
  by: SafeNameSchema,
  machine: SafeNameSchema
}

export const AreaSchema = z.union([z.array(FcpCodeSchema), z.literal('all')])

export const AppEventSchema = z.discriminatedUnion('type', [
  z.object({
    ...eventBase,
    type: z.literal('notice_sent'),
    fcpCode: FcpCodeSchema,
    phone: z.string().regex(/^\d{8,15}$/),
    templateId: z.string().min(1),
    message: z.string().min(1).max(4000),
    /** Aviso por participante (FR-124): no cuenta como último aviso de la FCP. */
    participantId: z.string().min(1).max(40).optional(),
    photo: z.object({
      reportId: ReportIdSchema,
      keys: z.array(z.string()), // `${indicatorId}|${participantId}`
      fcpLevel: z.partialRecord(IndicatorIdSchema, count)
    })
  }),
  z.object({
    ...eventBase,
    type: z.literal('notice_voided'),
    noticeId: z.uuid(),
    reason: z.string().trim().min(1).max(500)
  }),
  z.object({
    ...eventBase,
    type: z.literal('contact_updated'),
    fcpCode: FcpCodeSchema,
    contactName: z.string().trim().max(80),
    phone: z.string().max(20)
  }),
  z.object({
    ...eventBase,
    type: z.literal('note_added'),
    fcpCode: FcpCodeSchema,
    text: z.string().trim().min(1).max(2000)
  }),
  z.object({ ...eventBase, type: z.literal('legacy_imported'), sourceHash: z.string().min(1) }),
  z.object({
    ...eventBase,
    type: z.literal('profile_updated'),
    displayName: DisplayNameSchema,
    areaFcpCodes: AreaSchema
  })
])

// ── Conexión a la base avisos_sds (US11). Sin contraseña: la da pgpass.conf ──
export const DbConnectionSchema = z.object({
  host: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[A-Za-z0-9.\-:[\]]+$/),
  port: z.number().int().min(1).max(65535),
  database: z
    .string()
    .trim()
    .min(1)
    .max(63)
    .regex(/^[A-Za-z0-9_-]+$/),
  user: z
    .string()
    .trim()
    .min(1)
    .max(63)
    .regex(/^[A-Za-z0-9_.-]+$/)
})

// ── userData/local-settings.json (no se comparte) ────────────────────────
export const LocalSettingsSchema = z.object({
  v: z.literal(1).default(1),
  dataFolder: z.string().nullable().default(null), // carpeta elegida (contiene Indicadores-datos/)
  displayName: z.string().nullable().default(null),
  reduceEffects: z.boolean().default(false),
  /** "Modo carpeta de red" (T052): el vigilante sondea la carpeta en vez de esperar avisos del sistema. */
  networkFolderMode: z.boolean().default(false),
  lastSeenReportId: z.string().nullable().default(null),
  windowBounds: z
    .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .nullable()
    .default(null),
  /** Solo en la PC del admin que lee la base (US11). */
  database: DbConnectionSchema.nullable().default(null)
})
