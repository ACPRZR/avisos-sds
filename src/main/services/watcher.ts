import { watch } from 'chokidar'
import { sep } from 'node:path'

/**
 * Vigila el espacio de datos (T020, plan §4.3): chokidar con `awaitWriteFinish`, ignora `*.tmp`,
 * agrupa los cambios (espera de 1 s) y además revisa todo cada 60 s, porque OneDrive no siempre avisa.
 */

export type WatcherOptions = {
  /** "Modo carpeta de red" (T052): sondeo en vez de eventos del sistema. */
  usePolling?: boolean
  debounceMs?: number
  periodicMs?: number
  onError?: () => void
}

export type DataWatcher = { close: () => Promise<void> }

export function watchDataSpace(
  root: string,
  onChange: () => void,
  opts: WatcherOptions = {}
): DataWatcher {
  const debounceMs = opts.debounceMs ?? 1000
  const periodicMs = opts.periodicMs ?? 60_000
  const installer = `${sep}instalador`

  const watcher = watch(root, {
    ignoreInitial: true,
    ignored: (path: string) => path.endsWith('.tmp') || path.includes(installer),
    awaitWriteFinish: { stabilityThreshold: 500, pollInterval: 100 },
    usePolling: opts.usePolling ?? false,
    interval: 2000
  })

  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = (): void => {
    clearTimeout(timer)
    timer = setTimeout(onChange, debounceMs)
  }

  watcher.on('all', schedule)
  watcher.on('error', () => opts.onError?.())
  const periodic = setInterval(onChange, periodicMs)

  return {
    close: async () => {
      clearTimeout(timer)
      clearInterval(periodic)
      await watcher.close()
    }
  }
}
