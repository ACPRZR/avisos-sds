import { describe, expect, it, vi } from 'vitest'
import { buildWhatsAppUrl } from '@shared/domain/phone'
import { isAllowedWhatsAppUrl, openWhatsApp } from '../../src/main/services/whatsapp'

describe('whatsapp (T047): solo https://wa.me/<número>?text=…', () => {
  it('acepta el enlace que arma la app', () => {
    expect(isAllowedWhatsAppUrl(buildWhatsAppUrl('51987654321', 'Hola & ¿qué tal?'))).toBe(true)
  })

  it.each([
    'http://wa.me/51987654321?text=x',
    'https://wa.me.evil.com/51987654321',
    'https://evil.com/?https://wa.me/51987654321',
    'https://wa.me/51987654321/../x',
    'https://wa.me/abc?text=x',
    'https://wa.me/51987654321?text=x&other=1',
    'https://user@wa.me/51987654321',
    'https://wa.me:8443/51987654321',
    'file:///C:/Windows/System32/calc.exe',
    'javascript:alert(1)'
  ])('rechaza %s', (url) => {
    expect(isAllowedWhatsAppUrl(url)).toBe(false)
  })

  it('openWhatsApp no llama a openExternal con un enlace no permitido', async () => {
    const open = vi.fn(async () => {})
    await expect(openWhatsApp('https://evil.com', open)).rejects.toMatchObject({
      code: 'forbidden'
    })
    expect(open).not.toHaveBeenCalled()
    await openWhatsApp('https://wa.me/51987654321?text=Hola', open)
    expect(open).toHaveBeenCalledWith('https://wa.me/51987654321?text=Hola')
  })
})
