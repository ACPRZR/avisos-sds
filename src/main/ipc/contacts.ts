import { z } from 'zod'
import { normalizePhone } from '@shared/domain/phone'
import { FcpCodeSchema } from '@shared/domain/schemas'
import { AppError } from '@shared/errors'
import { IPC } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import type { Register } from './index'

/**
 * Handler `contacts.update` (T049). El contacto es un evento `contact_updated` en el JSONL
 * propio; al reconstruir el estado gana el cambio más reciente. El número se guarda normalizado.
 */
export function registerContacts(ctx: AppContext, register: Register): void {
  register(
    IPC.contacts.update,
    z.tuple([FcpCodeSchema, z.string().trim().max(80), z.string().max(30)]),
    async ([fcpCode, contactName, rawPhone]) => {
      const state = ctx.state
      if (!state) throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
      const phone = normalizePhone(rawPhone, state.settings.countryCode)
      if (!phone.ok) throw new AppError('invalid_input', phone.reason)
      await ctx.eventLog.append({
        ...ctx.eventBase(),
        type: 'contact_updated',
        fcpCode,
        contactName,
        phone: phone.phone
      })
      await ctx.reload()
    },
    { write: true }
  )
}
