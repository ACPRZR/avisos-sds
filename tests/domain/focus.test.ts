import { describe, expect, it } from 'vitest'
import { buildFocus, findParticipants } from '@shared/domain/focus'
import type { Pending, Snapshot } from '@shared/domain/types'

const p = (
  indicatorId: Pending['indicatorId'],
  fcpCode: string,
  participantId: string | null,
  value: number,
  outOfZone = true,
  extra: Record<string, string> = {}
): Pending => ({
  indicatorId,
  fcpCode,
  participantId,
  outOfZone,
  delay: {
    value,
    unit: indicatorId.startsWith('act') || indicatorId === 'no_escriben' ? 'months' : 'days'
  },
  extra
})

const snapshot: Pick<Snapshot, 'fcps' | 'pendings'> = {
  fcps: [
    {
      code: 'PE0001',
      name: '',
      pf: 'PF Norte 1',
      sds: 'SDS Uno',
      zona: 'Norte',
      managerPf: 'Gerente'
    },
    {
      code: 'PE0002',
      name: '',
      pf: 'PF Norte 2',
      sds: 'SDS Uno',
      zona: 'Norte',
      managerPf: 'Gerente'
    }
  ],
  pendings: [
    p('no_escriben', 'PE0001', 'PE0001001', 9, true, { name: 'Uno' }),
    p('cartas_relacionales', 'PE0001', 'PE0001001', 40),
    p('cartas_relacionales', 'PE0001', 'PE0001002', 120),
    p('cartas_relacionales', 'PE0001', 'PE0001003', 5, false),
    p('regalos', 'PE0001', null, 90),
    p('cartas_relacionales', 'PE0002', 'PE0002001', 10),
    p('cartas_relacionales', 'PE0002', 'PE0002002', 12)
  ]
}

describe('buildFocus', () => {
  const focus = buildFocus(snapshot, 'pe0001')

  it('un pétalo por indicador fuera de zona, en el orden del registro', () => {
    expect(focus?.petals.map((x) => x.id)).toEqual([
      'no_escriben',
      'cartas_relacionales',
      'regalos'
    ])
    expect(focus?.totalOutOfZone).toBe(4)
    expect(focus?.fcp).toMatchObject({ code: 'PE0001', pf: 'PF Norte 1', zona: 'Norte' })
  })

  it('peor atraso y porción del área', () => {
    const rel = focus?.petals.find((x) => x.id === 'cartas_relacionales')
    expect(rel?.worst).toEqual({ value: 120, unit: 'days' })
    expect(rel?.areaShare).toBeCloseTo(2 / 4)
    const scoped = buildFocus(snapshot, 'PE0001', ['PE0001'])
    expect(scoped?.petals.find((x) => x.id === 'cartas_relacionales')?.areaShare).toBe(1)
  })

  it('detalle ordenado por atraso, con "También en" y casos a nivel FCP', () => {
    const rows = focus?.details.cartas_relacionales ?? []
    expect(rows.map((r) => r.participantId)).toEqual(['PE0001002', 'PE0001001'])
    expect(rows[1].alsoIn).toEqual(['no_escriben'])
    expect(focus?.details.regalos?.[0]).toMatchObject({ participantId: null, alsoIn: [] })
    expect(focus?.petals.find((x) => x.id === 'regalos')?.fcpLevel).toBe(1)
  })

  it('cuenta participantes en 2+ indicadores', () => {
    expect(focus?.multiIndicatorParticipants).toBe(1)
  })

  it('null si la FCP no existe', () => {
    expect(buildFocus(snapshot, 'PE9999')).toBeNull()
  })
})

describe('findParticipants', () => {
  it('busca por inicio del ID (mínimo 3 caracteres) y junta sus indicadores', () => {
    expect(findParticipants(snapshot, 'PE')).toEqual([])
    const r = findParticipants(snapshot, 'pe0001001')
    expect(r).toEqual([
      {
        participantId: 'PE0001001',
        fcpCode: 'PE0001',
        indicators: ['no_escriben', 'cartas_relacionales']
      }
    ])
    expect(findParticipants(snapshot, 'PE000', 2)).toHaveLength(2)
  })
})
