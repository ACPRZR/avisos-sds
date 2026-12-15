import { WHATSAPP_PREFIX } from '@shared/domain/phone'
import { AppError } from '@shared/errors'

/**
 * Abrir WhatsApp (T047, plan §2.3): el ÚNICO uso de `shell.openExternal` en la app, y solo
 * para `https://wa.me/<número>?text=…`. Sin Electron: recibe la función que abre el enlace.
 */

const PHONE_PATH = /^\/\d{8,15}$/

export function isAllowedWhatsAppUrl(url: string): boolean {
  if (!url.startsWith(WHATSAPP_PREFIX)) return false
  try {
    const u = new URL(url)
    return (
      u.protocol === 'https:' &&
      u.hostname === 'wa.me' &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.hash &&
      PHONE_PATH.test(u.pathname) &&
      [...u.searchParams.keys()].every((k) => k === 'text')
    )
  } catch {
    return false
  }
}

export async function openWhatsApp(
  url: string,
  openExternal: (url: string) => Promise<void>
): Promise<void> {
  if (!isAllowedWhatsAppUrl(url)) {
    throw new AppError('forbidden', 'Solo se pueden abrir enlaces de WhatsApp.')
  }
  await openExternal(url)
}
