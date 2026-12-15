import { describe, expect, it } from 'vitest'
import {
  FcpCodeInputSchema,
  FcpCodesInputSchema,
  ParticipantIdInputSchema
} from '../../src/main/ipc/inputs'

/** Prueba de seguridad del 15-dic: el main solo acepta códigos con el formato real. */
describe('reglas estrictas de entrada al main', () => {
  it.each(['ZZ9001', 'zz9001', ' PE0001 '])('acepta el código %j', (c) => {
    expect(FcpCodeInputSchema.parse(c)).toBe(c.trim().toUpperCase())
  })

  it.each(['../../evil', '<script>', "PE0001'; DROP TABLE x;--", '', 'PE', 'ZZ9001/..', '9001'])(
    'rechaza el código %j',
    (c) => {
      expect(FcpCodeInputSchema.safeParse(c).success).toBe(false)
    }
  )

  it('IDs de participante: FCP + dígitos, nada más', () => {
    expect(ParticipantIdInputSchema.parse('zz900100703')).toBe('ZZ900100703')
    expect(ParticipantIdInputSchema.safeParse('A'.repeat(500)).success).toBe(false)
    expect(ParticipantIdInputSchema.safeParse('ZZ9001<img>').success).toBe(false)
  })

  it('listas de FCP: "all" o códigos válidos', () => {
    expect(FcpCodesInputSchema.parse('all')).toBe('all')
    expect(FcpCodesInputSchema.safeParse(['PE0001', '<script>']).success).toBe(false)
  })
})
