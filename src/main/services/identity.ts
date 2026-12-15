import os from 'node:os'
import { AppError } from '@shared/errors'
import { toSafeName } from '@shared/domain/normalize'
import type { Identity, Role } from '@shared/domain/types'

/**
 * Identidad (T018, plan §5): usuario de Windows + nombre de la PC, limpios para usarse como carpeta.
 * SOLO en desarrollo (`allowDevOverrides`) se pueden simular con INDICADORES_USER e INDICADORES_MACHINE,
 * para probar varios usuarios en la misma PC.
 */

export type IdentityOptions = {
  allowDevOverrides: boolean
  env?: Record<string, string | undefined>
  system?: { username: string; hostname: string }
}

function systemIdentity(): { username: string; hostname: string } {
  let username: string
  try {
    username = os.userInfo().username
  } catch {
    username = process.env['USERNAME'] ?? 'usuario'
  }
  return { username, hostname: os.hostname() }
}

export function resolveIdentity(opts: IdentityOptions): Identity {
  const system = opts.system ?? systemIdentity()
  const env = opts.env ?? process.env
  const user = (opts.allowDevOverrides && env['INDICADORES_USER']) || system.username
  const machine = (opts.allowDevOverrides && env['INDICADORES_MACHINE']) || system.hostname
  return { username: toSafeName(user, 'usuario'), machine: toSafeName(machine, 'pc') }
}

/** Verificación real de permisos en el main (FR-072). Ocultar botones es solo ayuda visual. */
export function assertAdmin(role: Role): void {
  if (role !== 'admin') throw new AppError('forbidden', 'Solo un admin puede hacer esto.')
}
