import { newId } from '@shared/domain/ids'
import { AppError } from '@shared/errors'
import type { AppState, Identity, Snapshot } from '@shared/domain/types'
import { openDataSpace } from './services/data-space'
import { EventLog } from './services/event-log'
import { LocalSettingsStore } from './services/local-settings'
import { spacePaths } from './services/shared-store'
import { StateService } from './services/state-service'
import { watchDataSpace, type DataWatcher } from './services/watcher'

/**
 * Estado del proceso main: identidad, ajustes locales y, si hay carpeta configurada,
 * el espacio de datos abierto (state-service + event-log + watcher). Sin Electron.
 */

export type ContextDeps = {
  identity: Identity
  appVersion: string
  localSettingsFile: string
  allowDevOverrides: boolean
  broadcast: (state: AppState) => void
  log: (code: string, detail?: Record<string, number | string>) => void
}

export class AppContext {
  readonly local: LocalSettingsStore
  /** Carpeta elegida con el diálogo nativo. Crear o unirse solo acepta esta (el renderer no elige rutas libres). */
  pendingFolder: string | null = null

  private service: StateService | null = null
  private log_: EventLog | null = null
  private watcher: DataWatcher | null = null
  private root: string | null = null

  constructor(readonly deps: ContextDeps) {
    this.local = new LocalSettingsStore(deps.localSettingsFile)
  }

  get state(): AppState | null {
    return this.service?.current ?? null
  }

  /** Carpeta `Indicadores-datos` abierta, o `null`. */
  get spaceRoot(): string | null {
    return this.root
  }

  /** Snapshot (cacheado) de un reporte publicado. */
  snapshot(reportId: string): Promise<Snapshot> {
    if (!this.service)
      throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
    return this.service.getSnapshot(reportId)
  }

  /** Campos comunes de un evento nuevo de esta persona en esta PC. */
  eventBase(): { v: 1; id: string; at: string; by: string; machine: string } {
    const { username, machine } = this.deps.identity
    return { v: 1, id: newId(), at: new Date().toISOString(), by: username, machine }
  }

  get eventLog(): EventLog {
    if (!this.log_) throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
    return this.log_
  }

  /** Al iniciar: si hay carpeta guardada, intenta abrirla. Si falla, la configuración inicial lo explica. */
  async init(): Promise<void> {
    const { dataFolder } = await this.local.load()
    if (!dataFolder) return
    try {
      await this.open(dataFolder)
    } catch {
      this.deps.log('space_open_failed')
    }
  }

  async open(folder: string): Promise<void> {
    const { root } = await openDataSpace(folder)
    await this.start(root)
  }

  async start(root: string): Promise<void> {
    await this.stop()
    const { identity, appVersion, broadcast, log } = this.deps
    this.root = root
    this.log_ = new EventLog(spacePaths(root).events, identity)
    this.service = new StateService({
      root,
      identity,
      appVersion,
      getLocalDisplayName: () => this.local.current.displayName,
      getPrefs: () => ({
        reduceEffects: this.local.current.reduceEffects,
        networkFolderMode: this.local.current.networkFolderMode
      }),
      onState: broadcast,
      log
    })
    await this.service.reload()
    this.startWatcher()
  }

  /** Vigila la carpeta; con "Modo carpeta de red" (T052) sondea en vez de esperar avisos del sistema. */
  private startWatcher(): void {
    if (!this.root) return
    const { log } = this.deps
    this.watcher = watchDataSpace(this.root, () => void this.reload(), {
      usePolling: this.local.current.networkFolderMode,
      onError: () => log('watcher_error')
    })
  }

  /** Vuelve a crear el vigilante (al activar o desactivar "Modo carpeta de red"). */
  async restartWatcher(): Promise<void> {
    await this.watcher?.close()
    this.watcher = null
    this.startWatcher()
  }

  /** Recarga y devuelve el estado. Un error de lectura no tumba la app: se queda el último estado. */
  async reload(): Promise<AppState | null> {
    if (!this.service) return null
    try {
      return await this.service.reload()
    } catch {
      this.deps.log('reload_failed')
      return this.service.current
    }
  }

  async stop(): Promise<void> {
    await this.watcher?.close()
    this.watcher = null
    this.service = null
    this.log_ = null
    this.root = null
  }
}
