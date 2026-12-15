/**
 * Teléfonos (T044, FR-051): solo dígitos; un celular peruano de 9 dígitos que empieza con 9
 * recibe el código de país configurado (51). Válido si queda entre 11 y 15 dígitos.
 */

export type PhoneResult = { ok: true; phone: string } | { ok: false; reason: string }

export function normalizePhone(raw: string, countryCode = '51'): PhoneResult {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2) // 0051… → 51…
  if (digits.length === 0) return { ok: false, reason: 'Escribe un número de celular.' }
  if (digits.length === 9 && digits.startsWith('9')) digits = countryCode + digits
  if (digits.length < 11 || digits.length > 15) {
    return {
      ok: false,
      reason: 'El número no parece válido: revisa que tenga 9 dígitos (o el código de país).'
    }
  }
  return { ok: true, phone: digits }
}

/** Enlace de WhatsApp con el mensaje listo. El usuario es quien presiona "enviar" en WhatsApp. */
export function buildWhatsAppUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
}

export const WHATSAPP_PREFIX = 'https://wa.me/'
