import { ipcMain } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { is } from '@electron-toolkit/utils'
import { z } from 'zod'
import { IPC } from '@shared/ipc-contract'
import { dimWindowControls } from '../window-controls'
import type { AppContext } from '../context'
import { createHandler, type HandlerEvent, type HandlerOptions } from './handler'
import { registerConfig } from './config'
import { registerContacts } from './contacts'
import { registerExports } from './exports'
import { registerFocus } from './focus'
import { registerNotes } from './notes'
import { registerNotices } from './notices'
import { registerProfile } from './profile'
import { registerReports } from './reports'
import { registerSetup } from './setup'
import { registerState } from './state'

/** Registro de todos los handlers IPC (T021). */

/** Solo se aceptan pedidos de la propia app: el servidor de desarrollo o el index.html empaquetado. */
function makeIsTrustedUrl(): (url: string) => boolean {
  const devUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined
  const prodUrl = pathToFileURL(join(__dirname, '../renderer/index.html')).href.toLowerCase()
  return (url) => {
    try {
      if (devUrl) return new URL(url).origin === new URL(devUrl).origin
      return url.split('#')[0].toLowerCase() === prodUrl
    } catch {
      return false
    }
  }
}

export type Register = <S extends z.ZodType<readonly unknown[]>, R>(
  channel: string,
  schema: S,
  fn: (args: z.output<S>, event: HandlerEvent) => R | Promise<R>,
  opts?: HandlerOptions
) => void

export function registerIpc(ctx: AppContext): void {
  const deps = {
    isTrustedUrl: makeIsTrustedUrl(),
    getState: () => ctx.state,
    log: (code: string, detail: Record<string, string>) => ctx.deps.log(code, detail),
    debug: is.dev ? (e: unknown) => console.error(e) : undefined
  }
  const register: Register = (channel, schema, fn, opts) => {
    ipcMain.handle(channel, createHandler(channel, schema, fn, deps, opts))
  }

  registerSetup(ctx, register)
  registerState(ctx, register)
  registerProfile(ctx, register)
  registerReports(ctx, register)
  registerFocus(ctx, register)
  registerNotices(ctx, register)
  registerContacts(ctx, register)
  registerNotes(ctx, register)
  registerConfig(ctx, register)
  registerExports(ctx, register)
  // Solo visual: atenúa los botones de Windows mientras hay un diálogo o panel abierto (16-dic).
  register(IPC.ui.dimWindowControls, z.tuple([z.boolean()]), ([dimmed]) =>
    dimWindowControls(dimmed)
  )
}
