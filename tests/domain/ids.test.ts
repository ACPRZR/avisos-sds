import { describe, expect, it } from 'vitest'
import { REPORT_ID_RE, monthOf, newId, newReportId } from '@shared/domain/ids'

describe('newReportId', () => {
  it('usa la hora sin ":" (válida en Windows) y un sufijo de 6 caracteres', () => {
    const id = newReportId(new Date('2026-12-10T15:30:00.123Z'), () => 0)
    expect(id).toBe('2026-12-10T15-30-00Z_aaaaaa')
    expect(id).not.toContain(':')
    expect(id).toMatch(REPORT_ID_RE)
  })

  it('cubre todo el alfabeto con valores aleatorios límite', () => {
    expect(newReportId(new Date('2026-01-01T00:00:00Z'), () => 0.9999)).toBe(
      '2026-01-01T00-00-00Z_999999'
    )
  })

  it('genera ids distintos con el azar real', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newReportId()))
    expect(ids.size).toBe(200)
  })
})

describe('newId', () => {
  it('devuelve UUID v4', () => {
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

describe('monthOf', () => {
  it('devuelve el mes UTC', () => {
    expect(monthOf('2026-12-31T23:59:59.999Z')).toBe('2026-12')
    expect(monthOf('2027-01-01T00:00:00.000Z')).toBe('2027-01')
  })

  it('falla con una fecha inválida', () => {
    expect(() => monthOf('no es fecha')).toThrow()
  })
})
