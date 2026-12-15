import { z } from 'zod'
import { buildFocus, findParticipants, type FocusData } from '@shared/domain/focus'
import { FcpCodeSchema } from '@shared/domain/schemas'
import { IPC, type ParticipantHit } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import type { Register } from './index'

/**
 * Handlers `focus.*` (US10, FR-027). Leen el snapshot del reporte actual (en memoria):
 * los pendientes completos no viajan en el AppState porque pesan mucho.
 */
export function registerFocus(ctx: AppContext, register: Register): void {
  const currentSnapshot = async (): Promise<Awaited<ReturnType<AppContext['snapshot']>> | null> => {
    const current = ctx.state?.current
    return current ? ctx.snapshot(current.id) : null
  }

  register(
    IPC.focus.get,
    z.tuple([FcpCodeSchema, z.union([z.array(FcpCodeSchema).max(2000), z.literal('all')])]),
    async ([code, scope]): Promise<FocusData | null> => {
      const snapshot = await currentSnapshot()
      return snapshot ? buildFocus(snapshot, code, scope) : null
    }
  )

  register(
    IPC.focus.search,
    z.tuple([z.string().max(40)]),
    async ([query]): Promise<ParticipantHit[]> => {
      const snapshot = await currentSnapshot()
      return snapshot ? findParticipants(snapshot, query) : []
    }
  )
}
