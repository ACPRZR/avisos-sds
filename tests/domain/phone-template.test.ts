import { describe, expect, it } from 'vitest'
import { buildWhatsAppUrl, normalizePhone } from '@shared/domain/phone'
import { renderTemplate } from '@shared/domain/template'
import { DEFAULT_TEMPLATE_BODY } from '@shared/domain/defaults'

describe('normalizePhone (FR-051)', () => {
  it.each([
    ['987654321', '51987654321'],
    ['987 654 321', '51987654321'],
    ['+51 987 654 321', '51987654321'],
    ['0051987654321', '51987654321'],
    ['(51) 987-654-321', '51987654321']
  ])('%j → %j', (raw, expected) => {
    expect(normalizePhone(raw)).toEqual({ ok: true, phone: expected })
  })

  it('usa el código de país configurado', () => {
    expect(normalizePhone('987654321', '57')).toEqual({ ok: true, phone: '57987654321' })
  })

  it.each(['', 'abc', '12345', '87654321', '1234567890123456'])('rechaza %j', (raw) => {
    expect(normalizePhone(raw).ok).toBe(false)
  })
})

describe('buildWhatsAppUrl', () => {
  it('codifica el mensaje', () => {
    expect(buildWhatsAppUrl('51987654321', 'Hola María\n¿ok? & más')).toBe(
      'https://wa.me/51987654321?text=Hola%20Mar%C3%ADa%0A%C2%BFok%3F%20%26%20m%C3%A1s'
    )
  })
})

describe('renderTemplate (spec §8)', () => {
  const vars = {
    contacto: 'Ana',
    fcp: 'PE0749',
    fecha_reporte: '14 dic',
    usuario: 'Luis',
    counts: { no_escriben: 3, cartas_relacionales: 0, regalos: 2 }
  }

  it('reemplaza variables y omite indicadores en 0 en {detalle}', () => {
    expect(renderTemplate(DEFAULT_TEMPLATE_BODY, vars)).toBe(
      'Hola Ana, le saluda Luis del equipo SDS.\n' +
        'Según el reporte del 14 dic, el FCP PE0749 tiene 5 pendientes:\n' +
        '• No escriben: 3\n• Regalos: 2\n' +
        '¿Nos ayuda a ponerlos al día? ¡Gracias!'
    )
  })

  it('deja tal cual las variables desconocidas', () => {
    expect(renderTemplate('Hola {contacto} {otra}', vars)).toBe('Hola Ana {otra}')
  })
})
