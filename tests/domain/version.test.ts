import { describe, expect, it } from 'vitest'
import { compareVersions, isBelowMinVersion } from '@shared/domain/version'

describe('compareVersions', () => {
  it('compara número a número, no como texto', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBeGreaterThan(0)
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0)
    expect(compareVersions('1.2.3', '1.3.0')).toBeLessThan(0)
    expect(compareVersions('1.0.0-beta', '1.0.0')).toBe(0)
  })
})

describe('isBelowMinVersion', () => {
  it('marca solo lectura cuando la app es más antigua que la mínima', () => {
    expect(isBelowMinVersion('0.1.0', '0.2.0')).toBe(true)
    expect(isBelowMinVersion('0.2.0', '0.2.0')).toBe(false)
    expect(isBelowMinVersion('1.0.0', '0.2.0')).toBe(false)
  })
})
