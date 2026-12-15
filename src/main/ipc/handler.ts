import type { z } from 'zod'
import { AppError, isAppError } from '@shared/errors'
import type { AppState } from '@shared/domain/types'
import type { IpcResult } from '@shared/ipc-contract'
import { assertAdmin } from '../services/identity'

/**
 * Envoltorio de cada handler IPC (T021). Sin Electron, para poder probarlo.
 * Orden: remitente confiable → argumentos válidos (zod) → solo lectura (T026) → admin (FR-072) → acción.
 * Los errores se devuelven como `{ ok: false, error }` con un mensaje claro en español.
 */

export type HandlerEvent = { senderFrame?: { url: string } | null }

export type HandlerOptions = {
  /** Escribe en la carpeta compartida: se bloquea si la app está en solo lectura. */
  write?: boolean
  /** Solo admin. */
  admin?: boolean
}

export type HandlerDeps = {
  isTrustedUrl: (url: string) => boolean
  getState: () => AppState | null
  /** Registro técnico SIN datos personales: canal y nombre del error. */
  log?: (code: string, detail: Record<string, string>) => void
  /** Solo desarrollo: el error completo, para depurar. */
  debug?: (e: unknown) => void
}

const UNEXPECTED = 'Ocurrió un error inesperado. Intenta de nuevo.'

export function createHandler<S extends z.ZodType<readonly unknown[]>, R>(
  channel: string,
  schema: S,
  fn: (args: z.output<S>, event: HandlerEvent) => R | Promise<R>,
  deps: HandlerDeps,
  opts: HandlerOptions = {}
): (event: HandlerEvent, ...raw: unknown[]) => Promise<IpcResult<Awaited<R>>> {
  return async (event, ...raw) => {
    try {
      const url = event.senderFrame?.url
      if (!url || !deps.isTrustedUrl(url))
        throw new AppError('untrusted_sender', 'Solicitud rechazada.')

      const parsed = schema.safeParse(raw)
      if (!parsed.success) throw new AppError('invalid_input', 'Los datos enviados no son válidos.')

      if (opts.write || opts.admin) {
        const state = deps.getState()
        if (!state) throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
        if (opts.write && state.sync.readOnly) {
          throw new AppError(
            'read_only',
            `Esta versión de la app (${state.sync.appVersion}) es más antigua que la mínima del equipo ` +
              `(${state.sync.minAppVersion}). Funciona en solo lectura: instala la versión nueva.`
          )
        }
        if (opts.admin) assertAdmin(state.me.role)
      }

      return { ok: true, data: await fn(parsed.data, event) }
    } catch (e) {
      if (isAppError(e)) return { ok: false, error: { code: e.code, message: e.message } }
      deps.log?.('ipc_unexpected', { channel, error: e instanceof Error ? e.name : typeof e })
      deps.debug?.(e)
      return { ok: false, error: { code: 'unexpected', message: UNEXPECTED } }
    }
  }
}
