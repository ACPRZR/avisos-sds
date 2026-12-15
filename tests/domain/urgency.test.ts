import { describe, expect, it } from 'vitest'
import { computeUrgency, type UrgencyInput } from '@shared/domain/urgency'
import type { IndicatorId } from '@shared/domain/types'

const ALL: IndicatorId[] = [
  'no_escriben',
  'cartas_relacionales',
  'cartas_presentacion',
  'act_patrocinados',
  'act_no_patrocinados',
  'regalos'
]
const W = { weightBreadth: 0.5, weightVolume: 0.5, minIntensity: 0.3 }
const fcp = (
  code: string,
  outOfZone: UrgencyInput['outOfZone'],
  days: number | null = 5
): UrgencyInput => ({
  code,
  outOfZone,
  daysSinceNotice: days
})

describe('computeUrgency (spec §7)', () => {
  it('las FCP sin casos no aparecen; todo en cero = lista vacía', () => {
    expect(computeUrgency([fcp('A', {}), fcp('B', { regalos: 0 })], ALL, W)).toEqual([])
    expect(computeUrgency([], ALL, W)).toEqual([])
  })

  it('amplitud = indicadores fuera de zona ÷ activos; volumen por porción', () => {
    const [row] = computeUrgency([fcp('A', { no_escriben: 2, regalos: 1 })], ALL, W)
    expect(row.breadth).toBeCloseTo(2 / 6)
    expect(row.volume).toBe(1)
    expect(row.score).toBeCloseTo((2 / 6 + 1) / 2)
    expect(row.indicatorsOut).toEqual(['no_escriben', 'regalos'])
  })

  it('un indicador muy grande no domina: gana la FCP con problemas en varios frentes', () => {
    // Como PE0695 en spec §7: 132 casos casi todos en relacionales.
    const rows = computeUrgency(
      [
        fcp('GRANDE', { cartas_relacionales: 130, regalos: 2 }),
        fcp('AMPLIA', {
          cartas_relacionales: 10,
          no_escriben: 5,
          cartas_presentacion: 4,
          act_patrocinados: 6,
          regalos: 3
        }),
        fcp('OTRA', { cartas_relacionales: 20, no_escriben: 1 })
      ],
      ALL,
      W
    )
    expect(rows[0].code).toBe('AMPLIA')
    expect(rows.find((r) => r.code === 'GRANDE')?.total).toBe(132)
  })

  it('intensidad: la mayor = 1, la menor = mínimo (0,3); con una sola FCP = 1', () => {
    const rows = computeUrgency(
      [
        fcp('A', { no_escriben: 5, regalos: 5 }),
        fcp('B', { no_escriben: 1 }),
        fcp('C', { regalos: 2, no_escriben: 2 })
      ],
      ALL,
      W
    )
    expect(rows[0].intensity).toBe(1)
    expect(rows[rows.length - 1].intensity).toBeCloseTo(0.3)
    expect(computeUrgency([fcp('SOLA', { regalos: 1 })], ALL, W)[0].intensity).toBe(1)
  })

  it('empates: total de casos, luego días sin aviso (sin aviso primero), luego código', () => {
    const tie = { no_escriben: 1 }
    const rows = computeUrgency(
      [fcp('C', tie, 2), fcp('B', tie, null), fcp('A', tie, 10), fcp('D', tie, 10)],
      ['no_escriben'],
      W
    )
    expect(rows.map((r) => r.code)).toEqual(['B', 'A', 'D', 'C'])
  })

  it('con un filtro por indicador, solo cuenta ese indicador', () => {
    const rows = computeUrgency(
      [fcp('A', { regalos: 1, no_escriben: 50 }), fcp('B', { regalos: 3 })],
      ['regalos'],
      W
    )
    expect(rows.map((r) => r.code)).toEqual(['B', 'A'])
    expect(rows[0].breadth).toBe(1)
    expect(rows[1].total).toBe(1)
  })

  it('el puntaje queda entre 0 y 1 aunque los pesos no sumen 1', () => {
    const rows = computeUrgency([fcp('A', { regalos: 1 })], ['regalos'], {
      ...W,
      weightBreadth: 2,
      weightVolume: 1
    })
    expect(rows[0].score).toBe(1)
  })
})
