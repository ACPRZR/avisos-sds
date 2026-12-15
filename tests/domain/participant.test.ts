import { describe, expect, it } from 'vitest'
import { buildParticipantView, matchBySuffix, participantRoster } from '@shared/domain/participant'
import type { Pending } from '@shared/domain/types'

const p = (
  indicatorId: Pending['indicatorId'],
  participantId: string | null,
  outOfZone: boolean,
  extra: Partial<Pending> = {},
  fcpCode = 'ZZ9001'
): Pending => ({ indicatorId, fcpCode, participantId, outOfZone, ...extra })

const pendings: Pending[] = [
  p('cartas_relacionales', 'ZZ900100703', true, { delay: { value: 35, unit: 'days' } }),
  p('cartas_relacionales', 'ZZ900100703', true, { delay: { value: 120, unit: 'days' } }),
  p('no_escriben', 'ZZ900100703', false, { delay: { value: 7, unit: 'months' } }),
  p('act_patrocinados', 'ZZ900100703', true, {
    delay: { value: 25, unit: 'months' },
    severe: true
  }),
  p('regalos', null, true),
  p('no_escriben', 'ZZ900101703', true),
  p('no_escriben', 'ZZ900100803', true),
  p('no_escriben', 'ZZ900200703', true, {}, 'ZZ9002')
]

describe('participantRoster y matchBySuffix (FR-120)', () => {
  const roster = participantRoster(pendings, 'ZZ9001')

  it('solo participantes de esa FCP, sin repetir y ordenados', () => {
    expect(roster).toEqual(['ZZ900100703', 'ZZ900100803', 'ZZ900101703'])
  })

  it('por los últimos dígitos: con 2 hay varios, con 3 puede repetirse, con 4 es único', () => {
    expect(matchBySuffix(roster, '03')).toEqual(['ZZ900100703', 'ZZ900100803', 'ZZ900101703'])
    expect(matchBySuffix(roster, '703')).toEqual(['ZZ900100703', 'ZZ900101703'])
    expect(matchBySuffix(roster, '0703')).toEqual(['ZZ900100703'])
  })

  it('con letras busca por el inicio (ID completo); vacío no busca', () => {
    expect(matchBySuffix(roster, 'zz9001008')).toEqual(['ZZ900100803'])
    expect(matchBySuffix(roster, '  ')).toEqual([])
  })
})

describe('buildParticipantView (FR-121–FR-123)', () => {
  it('atrasado, por vencer o al día por indicador; solo una de las actualizaciones', () => {
    const v = buildParticipantView({ pendings }, 'ZZ9001', 'ZZ900100703')
    expect(v?.indicators.map((i) => [i.id, i.status, i.count])).toEqual([
      ['no_escriben', 'due', 1],
      ['cartas_relacionales', 'late', 2],
      ['cartas_presentacion', 'clear', 0],
      ['act_patrocinados', 'late', 1],
      ['regalos', 'clear', 0]
    ])
    expect(v?.indicators.find((i) => i.id === 'cartas_relacionales')?.worst).toEqual({
      value: 120,
      unit: 'days'
    })
    expect(v?.indicators.find((i) => i.id === 'act_patrocinados')?.severe).toBe(true)
    expect(v).toMatchObject({ late: 2, due: 1, clear: 2, total: 5 })
  })

  it('respeta los indicadores activos', () => {
    const v = buildParticipantView({ pendings }, 'ZZ9001', 'ZZ900100703', [
      'no_escriben',
      'regalos'
    ])
    expect(v?.indicators.map((i) => i.id)).toEqual(['no_escriben', 'regalos'])
  })

  it('un participante que no aparece en el reporte → null', () => {
    expect(buildParticipantView({ pendings }, 'ZZ9001', 'ZZ900199999')).toBeNull()
    expect(buildParticipantView({ pendings }, 'ZZ9001', 'ZZ900200703')).toBeNull()
  })
})
