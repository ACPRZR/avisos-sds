import type { AppErrorCode } from './errors'
import type { IndicatorSummary, SkippedGroup } from './domain/import'
import type { ExcelMismatch } from './domain/indicators/types'
import type { FocusData, FocusScope } from './domain/focus'
import type { ParticipantView } from './domain/participant'
import type { NoticePreview } from './domain/notice-compose'
import type {
  AppState,
  Area,
  IndicatorId,
  Profile,
  ReportMeta,
  Settings,
  Template,
  UserEntry
} from './domain/types'

/**
 * Contrato IPC (T021, plan §8). Canales `dominio:acción`.
 * Este archivo solo tiene constantes y tipos: lo importa el preload, que corre en sandbox
 * y no puede cargar paquetes como zod. Los esquemas de validación viven en el main.
 * Crece fase a fase.
 */

export const IPC = {
  setup: {
    status: 'setup:status',
    chooseFolder: 'setup:chooseFolder',
    createSpace: 'setup:createSpace',
    joinSpace: 'setup:joinSpace'
  },
  state: {
    get: 'state:get',
    changed: 'state:changed'
  },
  profile: {
    get: 'profile:get',
    save: 'profile:save'
  },
  reports: {
    pickAndPreview: 'reports:pickAndPreview',
    previewPath: 'reports:previewPath',
    recompute: 'reports:recompute',
    publish: 'reports:publish',
    discard: 'reports:discard',
    dbStatus: 'reports:dbStatus',
    dbConfigure: 'reports:dbConfigure',
    previewDatabase: 'reports:previewDatabase'
  },
  focus: {
    get: 'focus:get',
    search: 'focus:search',
    participant: 'focus:participant'
  },
  notices: {
    preview: 'notices:preview',
    send: 'notices:send',
    void: 'notices:void'
  },
  contacts: {
    update: 'contacts:update'
  },
  notes: {
    add: 'notes:add'
  },
  config: {
    saveSettings: 'config:saveSettings',
    saveTemplates: 'config:saveTemplates',
    saveUsers: 'config:saveUsers',
    setLocal: 'config:setLocal'
  },
  exports: {
    pendings: 'exports:pendings'
  },
  ui: {
    dimWindowControls: 'ui:dimWindowControls'
  }
} as const

/** Lo que el admin edita de settings.json (US8); v, rev y updated* los pone el main. */
export type SettingsInput = Pick<
  Settings,
  'countryCode' | 'zones' | 'urgency' | 'recentNoticeWarningDays' | 'enabledIndicators'
>

/** Exportar a Excel (US9): qué FCP e indicadores; el main arma el archivo y pide dónde guardarlo. */
export type ExportInput = { fcpCodes: string[] | 'all'; indicators: IndicatorId[] | 'all' }

export type { NoticePreview }

/** Resultado de enviar: el aviso ya quedó registrado; `opened` dice si WhatsApp se abrió. */
export type NoticeSendResult = { noticeId: string; opened: boolean }

export type NoticeSendInput = {
  fcpCode: string
  templateId: string
  message: string
  /** Aviso por participante (FR-124). */
  participantId?: string
}

/** Resultado de la búsqueda de participantes (Ctrl+K). */
export type ParticipantHit = { participantId: string; fcpCode: string; indicators: IndicatorId[] }

/** Vista previa de un reporte antes de publicarlo (US1-1). No incluye los pendientes (pesan mucho). */
export type ImportPreview = {
  previewId: string
  fileName: string
  /** Fecha de corte con la que se evaluaron las zonas (aaaa-mm-dd); editable. */
  cutoffDate: string
  summaries: IndicatorSummary[]
  sheetsFound: string[]
  sheetsMissing: string[]
  errors: string[]
  warnings: string[]
  skippedByReason: SkippedGroup[]
  mismatchSample: ExcelMismatch[]
  unknownFcps: string[]
  fcpCount: number
  fcpsWithOutOfZone: number
  totalOutOfZone: number
  canPublish: boolean
}

/** Conexión a la base avisos_sds (US11). La contraseña NO viaja: la toma pg de pgpass.conf. */
export type DbConnection = { host: string; port: number; database: string; user: string }

/** Un corte de indicators.cutoff, con el resumen de sus archivos de origen. */
export type DbCutoff = {
  id: number
  cutoffDate: string
  loadedAt: string | null
  files: number
  rowsLoaded: number
  rowsRejected: number
}

export type DbStatus = {
  /** null = todavía no se configuró en esta PC. */
  connection: DbConnection | null
  ok: boolean
  error: string | null
  cutoffs: DbCutoff[]
}

export type IpcError = { code: AppErrorCode; message: string }
export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcError }

export type SetupStatus = {
  configured: boolean
  dataFolder: string | null
  /** Hay una carpeta guardada pero no se pudo abrir su espacio (movida, sin sincronizar…). */
  needsJoin: boolean
  appVersion: string
}

/** Resultado de elegir carpeta: la carpeta normalizada y si ya tiene un espacio de datos. */
export type FolderChoice = { folder: string; hasSpace: boolean }

export type ProfileInput = { displayName: string; areaFcpCodes: Area }

export interface Api {
  setup: {
    status(): Promise<SetupStatus>
    chooseFolder(): Promise<FolderChoice | null>
    createSpace(folder: string, displayName: string): Promise<void>
    joinSpace(folder: string, displayName: string): Promise<void>
  }
  state: {
    get(): Promise<AppState>
    /** Devuelve la función para desuscribirse. */
    onChange(cb: (s: AppState) => void): () => void
  }
  profile: {
    get(): Promise<Profile | null>
    save(p: ProfileInput): Promise<void>
  }
  /** Solo admin (US1). */
  reports: {
    /** Abre el diálogo para elegir el .xlsx. `null` si se cancela. */
    pickAndPreview(cutoffDate?: string): Promise<ImportPreview | null>
    /** Archivo soltado sobre la ventana (ruta obtenida con `files.pathForFile`). */
    previewPath(path: string, cutoffDate?: string): Promise<ImportPreview>
    /** Recalcula con otra fecha de corte, sin volver a leer el archivo. */
    recompute(previewId: string, cutoffDate: string): Promise<ImportPreview>
    publish(previewId: string): Promise<ReportMeta>
    discard(previewId: string): Promise<void>
    /** US11: estado de la conexión a la base y cortes disponibles. */
    dbStatus(): Promise<DbStatus>
    /** Guarda la conexión de esta PC (sin contraseña) y la prueba. */
    dbConfigure(connection: DbConnection): Promise<DbStatus>
    /** Vista previa de un corte de la base (misma `ImportPreview` que el Excel). */
    previewDatabase(cutoffId: number, cutoffDate?: string): Promise<ImportPreview>
  }
  /** Foco de una FCP (US10) y búsqueda global. Solo lectura, cualquier rol. */
  focus: {
    /** `scope`: FCP con las que se compara la "porción del área" (Mi área o todas). `null` si no existe. */
    get(code: string, scope: FocusScope): Promise<FocusData | null>
    search(query: string): Promise<ParticipantHit[]>
    /** Vista por participante (FR-120–FR-123): null si no aparece en el reporte de esa FCP. */
    participant(code: string, participantId: string): Promise<ParticipantView | null>
  }
  /** Avisos por WhatsApp (US3). Cualquier rol; anular solo el autor o un admin. */
  notices: {
    /** Mensaje armado con la plantilla, número normalizado y advertencia de aviso reciente. */
    preview(
      fcpCode: string,
      opts?: { templateId?: string; participantIds?: string[]; participantId?: string }
    ): Promise<NoticePreview>
    /** Registra el aviso (con la foto de atrasos) y DESPUÉS abre WhatsApp. */
    send(input: NoticeSendInput): Promise<NoticeSendResult>
    void(noticeId: string, reason: string): Promise<void>
  }
  contacts: {
    update(fcpCode: string, contactName: string, phone: string): Promise<void>
  }
  /** Notas de seguimiento por FCP (US5). */
  notes: {
    add(fcpCode: string, text: string): Promise<void>
  }
  /** Configuración (US8). Los `save*` son solo admin y mandan la `rev` que se estaba editando. */
  config: {
    saveSettings(settings: SettingsInput, expectedRev: number): Promise<void>
    saveTemplates(templates: Template[], expectedRev: number): Promise<void>
    saveUsers(users: UserEntry[], expectedRev: number): Promise<void>
    /** Ajustes de esta PC (cualquier rol): "Reducir efectos" y "Modo carpeta de red" (T052). */
    setLocal(patch: { reduceEffects?: boolean; networkFolderMode?: boolean }): Promise<void>
  }
  /** Exportar a Excel (US9). Devuelve el nombre del archivo guardado, o null si se canceló. */
  exports: {
    pendings(input: ExportInput): Promise<string | null>
  }
  /** Ventana: botones de Windows atenuados mientras hay un diálogo o panel abierto (solo visual). */
  ui: {
    dimWindowControls(dimmed: boolean): Promise<void>
  }
  /** Solo en el preload (no es IPC): ruta real de un archivo arrastrado. */
  files: {
    pathForFile(file: File): string
  }
}

type Bridged<F> = F extends (...args: infer A) => Promise<infer R>
  ? (...args: A) => Promise<IpcResult<R>>
  : F

/** Lo que expone el preload en `window.api`: igual que `Api`, pero sin lanzar errores (devuelve IpcResult). */
export type BridgeApi = { [K in keyof Api]: { [M in keyof Api[K]]: Bridged<Api[K][M]> } }
