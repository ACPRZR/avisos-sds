import { describe, expect, it } from 'vitest'
import { buildWhatsAppUrl, normalizePhone } from '@shared/domain/phone'
import { renderTemplate } from '@shared/domain/template'
import {
  DEFAULT_TEMPLATE_BODY,
  PARTICIPANT_TEMPLATE_BODY,
  upgradeTemplates
} from '@shared/domain/defaults'
import type { Templates } from '@shared/domain/types'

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
    zona: 'Norte',
    fecha_reporte: '14 dic',
    usuario: 'Luis',
    counts: { no_escriben: 3, cartas_relacionales: 0, regalos: 2 }
  }

  it('reemplaza variables y omite indicadores en 0 en {detalle}', () => {
    expect(renderTemplate(DEFAULT_TEMPLATE_BODY, vars)).toBe(
      '¡Hola, prójimo! Le saluda Luis, asociado de apoyo de la zona Norte 😊\n' +
        'Revisando los pendientes de cada FCP, notamos que a la fecha, la PE0749 tiene los siguientes:\n' +
        '\n' +
        '• Participantes que no escriben: 3\n• Regalos: 2\n' +
        '\n' +
        'Le pido su apoyo para avanzar con los pendientes y hacerme saber si necesita soporte en algún proceso, estoy para servirle 🙌'
    )
  })

  it('{detalle} usa el nombre de cada indicador en el aviso', () => {
    const all = {
      no_escriben: 1,
      cartas_relacionales: 2,
      cartas_presentacion: 3,
      act_patrocinados: 4,
      act_no_patrocinados: 5,
      regalos: 6
    }
    expect(renderTemplate('{detalle}', { ...vars, counts: all })).toBe(
      [
        '• Participantes que no escriben: 1',
        '• Cartas relacionales pendientes: 2',
        '• Cartas de presentación pendientes: 3',
        '• Actualización de patrocinados: 4',
        '• Actualización de no patrocinados: 5',
        '• Regalos: 6'
      ].join('\n')
    )
  })

  it('deja tal cual las variables desconocidas', () => {
    expect(renderTemplate('Hola {contacto} {otra}', vars)).toBe('Hola Ana {otra}')
  })
})

describe('upgradeTemplates (plantilla del 16-dic)', () => {
  const OLD = [
    'Hola {contacto}, le saluda {usuario} del equipo SDS.',
    'Según el reporte del {fecha_reporte}, el FCP {fcp} tiene {total} pendientes:',
    '{detalle}',
    '¿Nos ayuda a ponerlos al día? ¡Gracias!'
  ].join('\r\n')
  const file = (body: string): Templates => ({
    v: 1 as const,
    rev: 4,
    updatedBy: 'ana',
    updatedAt: '2026-12-14T10:00:00.000Z',
    templates: [
      { id: 'default', name: 'Aviso por FCP', body, isDefault: true },
      { id: 't-2', name: 'Corto', body: 'Hola {contacto}', isDefault: false }
    ]
  })

  it('la inicial anterior sin editar pasa al texto nuevo; las demás no se tocan', () => {
    const up = upgradeTemplates(file(OLD))
    expect(up.templates[0]!.body).toBe(DEFAULT_TEMPLATE_BODY)
    expect(up.templates[1]!.body).toBe('Hola {contacto}')
    expect(up.rev).toBe(4)
  })

  it('una plantilla que el admin editó se respeta; falta la del participante → se agrega', () => {
    const edited = file(OLD.replace('¡Gracias!', '¡Mil gracias!'))
    const up = upgradeTemplates(edited)
    expect(up.templates.slice(0, 2)).toEqual(edited.templates)
    expect(up.templates[2]).toMatchObject({
      id: 'participante',
      kind: 'participant',
      isDefault: false,
      body: PARTICIPANT_TEMPLATE_BODY
    })
    expect(upgradeTemplates(up)).toBe(up)
  })
})
