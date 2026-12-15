import { z } from 'zod'
import { AppError } from '@shared/errors'
import type { AppState } from '@shared/domain/types'
import { IPC } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import type { Register } from './index'

/** Handler `state.get` (T022). Los cambios llegan solos por `state:changed`. */
export function registerState(ctx: AppContext, register: Register): void {
  register(IPC.state.get, z.tuple([]), (): AppState => {
    const state = ctx.state
    if (!state) throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
    return state
  })
}
