import { z } from 'zod'
import { buildFocus, findParticipants, type FocusData } from '@shared/domain/focus'
import { buildParticipantView, type ParticipantView } from '@shared/domain/participant'
import { FcpCodeInputSchema, FcpCodesInputSchema, ParticipantIdInputSchema } from './inputs'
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
    z.tuple([FcpCodeInputSchema, FcpCodesInputSchema]),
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

  register(
    IPC.focus.participant,
    z.tuple([FcpCodeInputSchema, ParticipantIdInputSchema]),
    async ([code, participantId]): Promise<ParticipantView | null> => {
      const snapshot = await currentSnapshot()
      if (!snapshot) return null
      const enabled = ctx.state?.settings.enabledIndicators
      return buildParticipantView(
        snapshot,
        code.toUpperCase(),
        participantId.toUpperCase(),
        enabled
      )
    }
  )
}
