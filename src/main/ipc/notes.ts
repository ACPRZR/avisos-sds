import { z } from 'zod'
import { FcpCodeSchema } from '@shared/domain/schemas'
import { AppError } from '@shared/errors'
import { IPC } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import type { Register } from './index'

/** Handler `notes.add` (T059, US5): una nota es un evento `note_added` en el JSONL propio. */
export function registerNotes(ctx: AppContext, register: Register): void {
  register(
    IPC.notes.add,
    z.tuple([FcpCodeSchema, z.string().trim().min(1).max(2000)]),
    async ([fcpCode, text]) => {
      if (!ctx.state) throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
      await ctx.eventLog.append({ ...ctx.eventBase(), type: 'note_added', fcpCode, text })
      await ctx.reload()
    },
    { write: true }
  )
}
