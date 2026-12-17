import { buildState, sortReports } from '@shared/domain/build-state'
import { defaultSettings, defaultTemplates, upgradeTemplates } from '@shared/domain/defaults'
import {
  ManifestSchema,
  SettingsSchema,
  SnapshotSchema,
  TemplatesSchema,
  UsersSchema
} from '@shared/domain/schemas'
import type { AppState, Identity, Settings, Snapshot, Templates, Users } from '@shared/domain/types'
import { readAllEvents } from './event-log'
import {
  findConflictCopies,
  fsRetries,
  latestMtime,
  listReports,
  readJson,
  reportPaths,
  spacePaths,
  type SpacePaths
} from './shared-store'

/**
 * Fuente única de verdad (T020, plan §3). Lee todo el espacio, arma el AppState con `buildState`
 * y lo entrega con `onState` (el main lo envía como `state:changed`) solo si cambió.
 */

type LastGood = { settings: Settings; templates: Templates; users: Users }

export type StateServiceDeps = {
  root: string
  identity: Identity
  appVersion: string
  getLocalDisplayName: () => string | null
  /** Ajustes de esta PC que la interfaz necesita ("Reducir efectos", "Modo carpeta de red"). */
  getPrefs?: () => AppState['prefs']
  onState: (state: AppState) => void
  /** Avisos técnicos sin datos personales: solo un código y números. */
  log?: (code: string, detail?: Record<string, number>) => void
}

export class StateService {
  private readonly paths: SpacePaths
  private state: AppState | null = null
  private lastJson = ''
  /** Los snapshots nunca cambian una vez publicados: se guardan en memoria. */
  private readonly snapshots = new Map<string, Snapshot>()
  /** Última configuración válida: si un archivo llega dañado o a medio sincronizar, se sigue con esta. */
  private lastGood: Partial<LastGood> = {}
  private running: Promise<AppState> | null = null
  private again = false
  /** Reintentos ya registrados (T053): en cada recarga se informa solo cuántos hubo desde la anterior. */
  private retriesLogged = fsRetries.count

  constructor(private readonly deps: StateServiceDeps) {
    this.paths = spacePaths(deps.root)
  }

  get current(): AppState | null {
    return this.state
  }

  /** Recarga todo. Si llega otra petición mientras recarga, se hace una vuelta más al terminar. */
  reload(): Promise<AppState> {
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = (async () => {
      try {
        let state: AppState
        do {
          this.again = false
          state = await this.load()
        } while (this.again)
        return state
      } finally {
        this.running = null
      }
    })()
    return this.running
  }

  async getSnapshot(reportId: string): Promise<Snapshot> {
    const cached = this.snapshots.get(reportId)
    if (cached) return cached
    const snapshot = await readJson(reportPaths(this.paths, reportId).snapshot, SnapshotSchema)
    this.snapshots.set(reportId, snapshot)
    return snapshot
  }

  private async load(): Promise<AppState> {
    const { paths, deps } = this
    const manifest = await readJson(paths.manifest, ManifestSchema)
    const stamp = { by: manifest.createdBy, at: manifest.createdAt }

    const settings = await this.readConfig(
      'settings',
      () => readJson(paths.settings, SettingsSchema),
      () => defaultSettings(stamp)
    )
    const templates = await this.readConfig(
      'templates',
      async () => upgradeTemplates(await readJson(paths.templates, TemplatesSchema)),
      () => defaultTemplates(stamp)
    )
    const users = await this.readConfig(
      'users',
      () => readJson(paths.users, UsersSchema),
      () => ({ v: 1 as const, rev: 1, updatedBy: stamp.by, updatedAt: stamp.at, users: [] })
    )

    const { reports, invalid, misplaced } = await listReports(paths)
    if (invalid > 0) deps.log?.('reports_skipped', { count: invalid })

    const { events, skipped } = await readAllEvents(paths.events)
    if (skipped > 0) deps.log?.('event_lines_skipped', { count: skipped })

    const sorted = sortReports(reports)
    const [copies, lastDataChangeAt, snapshot, previous] = await Promise.all([
      findConflictCopies(paths),
      latestMtime(paths),
      this.currentSnapshot(sorted[0]?.id),
      this.currentSnapshot(sorted[1]?.id)
    ])
    const conflicts = [...copies, ...misplaced].sort()
    if (fsRetries.count > this.retriesLogged) {
      deps.log?.('fs_retries', { count: fsRetries.count - this.retriesLogged })
      this.retriesLogged = fsRetries.count
    }

    const state = buildState({
      identity: deps.identity,
      localDisplayName: deps.getLocalDisplayName(),
      appVersion: deps.appVersion,
      manifest,
      settings,
      templates: templates.templates,
      users: users.users,
      reports,
      events,
      fcpDirectory: snapshot?.fcps ?? [],
      pendings: snapshot?.pendings ?? [],
      sync: { lastDataChangeAt, conflicts, skippedLines: skipped },
      now: new Date().toISOString(),
      previous: previous ? { reportId: previous.reportId, pendings: previous.pendings } : null,
      revs: { templates: templates.rev, users: users.rev },
      prefs: deps.getPrefs?.() ?? { reduceEffects: false, networkFolderMode: false }
    })

    const json = JSON.stringify(state)
    if (json !== this.lastJson) {
      this.lastJson = json
      this.state = state
      deps.onState(state)
    }
    return state
  }

  private async readConfig<K extends keyof LastGood>(
    key: K,
    read: () => Promise<LastGood[K]>,
    fallback: () => LastGood[K]
  ): Promise<LastGood[K]> {
    try {
      const value = await read()
      this.lastGood[key] = value
      return value
    } catch {
      this.deps.log?.(`${key}_unreadable`)
      return this.lastGood[key] ?? fallback()
    }
  }

  /** Snapshot del reporte actual (cacheado); null si no hay reporte o no se puede leer aún. */
  private async currentSnapshot(currentReportId: string | undefined): Promise<Snapshot | null> {
    if (!currentReportId) return null
    try {
      return await this.getSnapshot(currentReportId)
    } catch {
      this.deps.log?.('snapshot_unreadable')
      return null
    }
  }
}
