import { describe, expect, it } from 'vitest'
import { conflictKind, describeConflicts } from '@shared/domain/conflicts'

/** T051 (FR-063): cada copia en conflicto se explica según qué archivo es. */
describe('copias en conflicto', () => {
  it('reconoce cada tipo de copia que hace OneDrive', () => {
    expect(conflictKind('config/settings-PC-SDS-01.json')).toBe('config')
    expect(conflictKind('config/templates-LAPTOP-7.json')).toBe('config')
    expect(conflictKind('events/ana@pc-a/2026-12-PC-A.jsonl')).toBe('events')
    expect(conflictKind('reports/2026-12-16T15-30-00Z_abc123/meta-PC-A.json')).toBe('report')
    expect(conflictKind('reports/2026-12-16T15-30-00Z_abc123-PC-A/')).toBe('report')
    expect(conflictKind('manifest-PC-A.json')).toBe('manifest')
  })

  it('lo que no es una copia conocida queda como "otro" (sin prometer que no se perdió nada)', () => {
    expect(conflictKind('config/notas.txt')).toBe('other')
    expect(conflictKind('events/ana@pc-a/borrador.txt')).toBe('other')
    expect(conflictKind('events/ana@pc-a/2026-12.jsonl.bak')).toBe('other')
  })

  it('arma el texto de qué es y qué hacer, en el mismo orden', () => {
    const info = describeConflicts([
      'config/users-PC-B.json',
      'events/luis@pc-b/2026-11-PC-B.jsonl'
    ])
    expect(info.map((c) => c.path)).toEqual([
      'config/users-PC-B.json',
      'events/luis@pc-b/2026-11-PC-B.jsonl'
    ])
    expect(info[0].action).toMatch(/admin/)
    expect(info[1].action).toMatch(/no se perdió nada/)
    expect(describeConflicts([])).toEqual([])
  })
})
