import { describe, expect, it } from 'vitest'
import { normalizeText, toSafeName } from '@shared/domain/normalize'

describe('normalizeText', () => {
  it.each([
    ['ID Participante', 'id participante'],
    ['  Días   en  atraso ', 'dias en atraso'],
    ['PRESENTACIÓN', 'presentacion'],
    ['Niño\tÑandú', 'nino nandu'],
    ['', '']
  ])('%j → %j', (input, expected) => {
    expect(normalizeText(input)).toBe(expected)
  })
})

describe('toSafeName', () => {
  it.each([
    ['APerez', 'aperez'],
    ['María López', 'maria-lopez'],
    ['LAPTOP-07', 'laptop-07'],
    ['maria.lopez', 'maria.lopez'],
    ['.oculto.', 'oculto'],
    ['a / b \\ c', 'a-b-c'],
    ['---', 'desconocido']
  ])('%j → %j', (input, expected) => {
    expect(toSafeName(input)).toBe(expected)
  })

  it('limita a 64 caracteres sin terminar en punto o guion', () => {
    const name = toSafeName('a'.repeat(63) + '-b')
    expect(name.length).toBeLessThanOrEqual(64)
    expect(name).not.toMatch(/[.-]$/)
  })
})
