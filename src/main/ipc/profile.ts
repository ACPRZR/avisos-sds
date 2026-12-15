import { z } from 'zod'
import { newId } from '@shared/domain/ids'
import { DisplayNameSchema } from '@shared/domain/schemas'
import { FcpCodesInputSchema } from './inputs'
import type { Profile } from '@shared/domain/types'
import { IPC } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import type { Register } from './index'

/**
 * Handlers `profile.*` (T025). El perfil (nombre + Mi área) es un evento `profile_updated`
 * en la carpeta de eventos propia: único escritor, y acompaña a la persona en otra PC (FR-102).
 */
export function registerProfile(ctx: AppContext, register: Register): void {
  register(IPC.profile.get, z.tuple([]), (): Profile | null => ctx.state?.profile ?? null)

  register(
    IPC.profile.save,
    z.tuple([z.object({ displayName: DisplayNameSchema, areaFcpCodes: FcpCodesInputSchema })]),
    async ([profile]) => {
      const { username, machine } = ctx.deps.identity
      await ctx.eventLog.append({
        v: 1,
        id: newId(),
        at: new Date().toISOString(),
        by: username,
        machine,
        type: 'profile_updated',
        displayName: profile.displayName,
        areaFcpCodes: profile.areaFcpCodes
      })
      await ctx.local.update({ displayName: profile.displayName })
      await ctx.reload()
    },
    { write: true }
  )
}
