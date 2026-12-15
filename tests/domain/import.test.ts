import { describe, expect, it } from 'vitest'
import { isoToDay } from '@shared/domain/dates'
import { DEFAULT_ZONES } from '@shared/domain/defaults'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
import { runImport } from '@shared/domain/import'
import { readWorkbook } from '../../src/main/services/report-source'
import { buildFixtureWorkbook, type FixtureOptions } from '../fixtures/generate-fixture'

/** US1-3: errores que bloquean la publicación y advertencias que no. */

const cutoffDay = isoToDay('2026-12-14') as number

function run(
  opts: FixtureOptions = {},
  enabled = [...INDICATOR_IDS]
): ReturnType<typeof runImport> {
  return runImport(readWorkbook(buildFixtureWorkbook(opts)), {
    cutoffDay,
    settings: { zones: DEFAULT_ZONES, enabledIndicators: enabled }
  })
}

describe('runImport: errores bloqueantes', () => {
  it('falta una hoja obligatoria', () => {
    const r = run({ omitSheet: 'Regalos' })
    expect(r.canPublish).toBe(false)
    expect(r.errors).toContain('Falta la hoja "Regalos".')
    expect(r.sheetsMissing).toEqual(['Regalos'])
    expect(r.summaries.find((s) => s.id === 'regalos')?.status).toBe('missing_sheet')
  })

  it('falta una columna clave', () => {
    const r = run({ dropColumn: { sheet: 'Relacionales', column: 'Fecha de Impresión' } })
    expect(r.canPublish).toBe(false)
    expect(r.errors[0]).toContain('Fecha de Impresión')
    expect(r.summaries.find((s) => s.id === 'cartas_relacionales')?.missingColumns).toEqual([
      'Fecha de Impresión'
    ])
  })

  it('falta el maestro de FCP', () => {
    const r = run({ omitSheet: 'Lista (no borrar)' })
    expect(r.canPublish).toBe(false)
    expect(r.errors[0]).toContain('Lista (no borrar)')
  })

  it('una hoja que comparten dos indicadores da un solo error', () => {
    const r = run({ omitSheet: 'Actualizaciones' })
    expect(r.errors.filter((e) => e.includes('Actualizaciones'))).toHaveLength(1)
  })
})

describe('runImport: indicadores desactivados', () => {
  it('no se leen ni bloquean si falta su hoja', () => {
    const r = run(
      { omitSheet: 'Regalos' },
      INDICATOR_IDS.filter((id) => id !== 'regalos')
    )
    expect(r.canPublish).toBe(true)
    expect(r.summaries.find((s) => s.id === 'regalos')?.status).toBe('disabled')
    expect(r.pendings.some((p) => p.indicatorId === 'regalos')).toBe(false)
  })
})

describe('runImport: la regla de zona configurada', () => {
  it('se usa la de la configuración; si es de otro tipo, la de spec §6.1', () => {
    const strict = runImport(readWorkbook(buildFixtureWorkbook()), {
      cutoffDay,
      settings: {
        zones: { ...DEFAULT_ZONES, no_escriben: { kind: 'months_gt', limit: 6 } },
        enabledIndicators: [...INDICATOR_IDS]
      }
    })
    expect(strict.summaries.find((s) => s.id === 'no_escriben')?.outOfZone).toBe(4)

    const wrong = runImport(readWorkbook(buildFixtureWorkbook()), {
      cutoffDay,
      settings: {
        zones: { ...DEFAULT_ZONES, no_escriben: { kind: 'days_open_gt', limit: 1 } },
        enabledIndicators: [...INDICATOR_IDS]
      }
    })
    expect(wrong.summaries.find((s) => s.id === 'no_escriben')?.outOfZone).toBe(3)
  })
})
