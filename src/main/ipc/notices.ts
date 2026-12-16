import { shell } from 'electron'
import { z } from 'zod'
import { buildPhoto, composeNotice, type NoticePreview } from '@shared/domain/notice-compose'
import { buildWhatsAppUrl, normalizePhone } from '@shared/domain/phone'
import { FcpCodeInputSchema, ParticipantIdInputSchema } from './inputs'
import { AppError } from '@shared/errors'
import { IPC, type NoticeSendResult } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import { openWhatsApp } from '../services/whatsapp'
import type { Register } from './index'

/**
 * Handlers `notices.*` (T047, US3). El aviso se registra en el JSONL propio ANTES de abrir
 * WhatsApp: así queda constancia aunque WhatsApp no abra (y quien lo envió puede anularlo).
 */
export function registerNotices(ctx: AppContext, register: Register): void {
  const requireState = (): NonNullable<AppContext['state']> => {
    if (!ctx.state) throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
    return ctx.state
  }

  register(
    IPC.notices.preview,
    z.tuple([
      FcpCodeInputSchema,
      z
        .object({
          templateId: z.string().max(40).optional(),
          participantIds: z.array(ParticipantIdInputSchema).max(500).optional(),
          participantId: ParticipantIdInputSchema.optional()
        })
        .optional()
    ]),
    async ([fcpCode, opts]): Promise<NoticePreview> => {
      const state = requireState()
      const snapshot = state.current ? await ctx.snapshot(state.current.id) : null
      const preview = composeNotice({
        state,
        snapshot,
        fcpCode,
        templateId: opts?.templateId,
        participantIds: opts?.participantIds,
        participantId: opts?.participantId,
        now: new Date().toISOString()
      })
      if (!preview) {
        throw new AppError(
          'not_found',
          opts?.participantId
            ? `${opts.participantId} no tiene pendientes en el reporte actual de ${fcpCode}.`
            : `No encontré la FCP ${fcpCode}.`
        )
      }
      return preview
    }
  )

  register(
    IPC.notices.send,
    z.tuple([
      z.object({
        fcpCode: FcpCodeInputSchema,
        templateId: z.string().min(1).max(40),
        message: z.string().trim().min(1).max(4000),
        participantId: ParticipantIdInputSchema.optional()
      })
    ]),
    async ([input]): Promise<NoticeSendResult> => {
      const state = requireState()
      if (!state.current) throw new AppError('not_found', 'Todavía no hay un reporte publicado.')
      const fcp = state.fcps.find((f) => f.code === input.fcpCode)
      if (!fcp) throw new AppError('not_found', `No encontré la FCP ${input.fcpCode}.`)
      const phone = fcp.contact
        ? normalizePhone(fcp.contact.phone, state.settings.countryCode)
        : null
      if (!phone?.ok) {
        throw new AppError('invalid_input', 'Primero guarda un número válido para esta FCP.')
      }

      const snapshot = await ctx.snapshot(state.current.id)
      const { participantId } = input
      if (
        participantId &&
        !snapshot.pendings.some((p) => p.fcpCode === fcp.code && p.participantId === participantId)
      ) {
        throw new AppError(
          'invalid_input',
          `${participantId} no está en el reporte de ${fcp.code}.`
        )
      }
      const event = {
        ...ctx.eventBase(),
        type: 'notice_sent' as const,
        fcpCode: input.fcpCode,
        phone: phone.phone,
        templateId: input.templateId,
        message: input.message,
        ...(participantId ? { participantId } : {}),
        photo: buildPhoto(snapshot, input.fcpCode, participantId)
      }
      await ctx.eventLog.append(event)
      await ctx.reload()

      try {
        // Solo desarrollo: INDICADORES_NO_WHATSAPP=1 registra el aviso sin abrir el enlace (pruebas).
        const skip = ctx.deps.allowDevOverrides && process.env['INDICADORES_NO_WHATSAPP'] === '1'
        await openWhatsApp(buildWhatsAppUrl(phone.phone, input.message), (url) =>
          skip ? Promise.resolve() : shell.openExternal(url)
        )
        return { noticeId: event.id, opened: true }
      } catch {
        ctx.deps.log('whatsapp_open_failed')
        return { noticeId: event.id, opened: false }
      }
    },
    { write: true }
  )

  register(
    IPC.notices.void,
    z.tuple([z.uuid(), z.string().trim().min(1).max(500)]),
    async ([noticeId, reason]) => {
      const state = requireState()
      const notice = state.notices.find((n) => n.id === noticeId)
      if (!notice) throw new AppError('not_found', 'No encontré ese aviso.')
      if (notice.voided) throw new AppError('invalid_input', 'Ese aviso ya está anulado.')
      // La misma regla se aplica al reconstruir el estado (plan §6.2); aquí se avisa antes.
      if (notice.by !== state.me.username && state.me.role !== 'admin') {
        throw new AppError('forbidden', 'Solo quien envió el aviso o un admin pueden anularlo.')
      }
      await ctx.eventLog.append({ ...ctx.eventBase(), type: 'notice_voided', noticeId, reason })
      await ctx.reload()
    },
    { write: true }
  )
}
