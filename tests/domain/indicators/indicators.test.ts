import { describe, expect, it } from 'vitest'
import { isoToDay } from '@shared/domain/dates'
import { DEFAULT_ZONES } from '@shared/domain/defaults'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
import { runImport, type ImportComputation } from '@shared/domain/import'
import type { IndicatorId } from '@shared/domain/types'
import { readWorkbook } from '../../../src/main/services/report-source'
import { FIXTURE_EXPECTED, buildFixtureWorkbook } from '../../fixtures/generate-fixture'

/** T029: cada indicador contra el fixture sintético (conteos, descartes, nivel FCP, regla de Q1). */

const CUTOFF = isoToDay(FIXTURE_EXPECTED.cutoffDate) as number

function run(cutoff = CUTOFF): ImportComputation {
  return runImport(readWorkbook(buildFixtureWorkbook()), {
    cutoffDay: cutoff,
    settings: { zones: DEFAULT_ZONES, enabledIndicators: [...INDICATOR_IDS] }
  })
}

const result = run()
const summary = (id: IndicatorId): ImportComputation['summaries'][number] =>
  result.summaries.find((s) => s.id === id) as ImportComputation['summaries'][number]
const pendingsOf = (id: IndicatorId): ImportComputation['pendings'] =>
  result.pendings.filter((p) => p.indicatorId === id)

describe('fixture completo', () => {
  it('no tiene errores y se puede publicar', () => {
    expect(result.errors).toEqual([])
    expect(result.canPublish).toBe(true)
  })

  it.each(INDICATOR_IDS)('%s: conteos esperados', (id) => {
    const s = summary(id)
    const e = FIXTURE_EXPECTED.byIndicator[id]
    expect({
      rows: s.rows,
      outOfZone: s.outOfZone,
      severe: s.severe,
      fcpLevelOutOfZone: s.fcpLevelOutOfZone,
      skipped: s.skipped,
      mismatches: s.mismatches
    }).toEqual(e)
  })

  it('totales, FCP con casos y FCP fuera del maestro', () => {
    expect(result.pendings.filter((p) => p.outOfZone)).toHaveLength(FIXTURE_EXPECTED.totalOutOfZone)
    expect(result.fcpsWithOutOfZone).toBe(FIXTURE_EXPECTED.fcpsWithOutOfZone)
    expect(result.unknownFcps).toEqual(FIXTURE_EXPECTED.unknownFcps)
    expect(result.warnings.some((w) => w.includes('PE0099'))).toBe(true)
    expect(result.fcps).toHaveLength(FIXTURE_EXPECTED.masterFcps + 1)
    expect(result.fcps.find((f) => f.code === 'PE0003')).toMatchObject({
      pf: 'PF Lima 1',
      zona: 'Lima',
      sds: 'SDS Dos'
    })
  })
})

describe('no escriben', () => {
  it('7 meses exactos está en zona; el FCP sale del ID', () => {
    const p = pendingsOf('no_escriben')
    expect(p.find((x) => x.participantId === 'PE0001002')?.outOfZone).toBe(false)
    expect(p.find((x) => x.participantId === 'PE0099001')?.fcpCode).toBe('PE0099')
  })

  it('el detalle solo se guarda para lo que está fuera de zona', () => {
    const p = pendingsOf('no_escriben')
    expect(p.find((x) => x.participantId === 'PE0001001')?.extra).toMatchObject({
      name: 'Niña Uno',
      monthsWithoutWriting: '9'
    })
    expect(p.find((x) => x.participantId === 'PE0001002')?.extra).toBeUndefined()
  })

  it('FR-124: de lo que está en zona solo quedan ID de carta, fechas y tipo de regalo', () => {
    const allowed = new Set(['letterId', 'dueDate', 'lastReviewDate', 'giftType', 'giftSubType'])
    const inZone = result.pendings.filter((x) => !x.outOfZone)
    expect(inZone.length).toBeGreaterThan(0)
    for (const x of inZone) {
      for (const key of Object.keys(x.extra ?? {})) expect(allowed.has(key)).toBe(true)
    }
  })

  it('descarta la fila sin ID con su motivo y número de fila', () => {
    expect(result.skippedSample).toContainEqual({
      indicatorId: 'no_escriben',
      sheet: 'NoEscriben',
      row: 6,
      reason: 'Sin ID Participante'
    })
  })
})

describe('cartas', () => {
  it('encuentra el encabezado en la fila 3 de Presentación', () => {
    expect(summary('cartas_presentacion').rows).toBe(5)
  })

  it('calcula vencimiento y días de atraso (regreso, impresión + 15/30, permite + 15/30)', () => {
    const p = pendingsOf('cartas_presentacion')
    const late = (id: string): number | undefined =>
      p.find((x) => x.participantId === id)?.delay?.value
    expect(late('PE0001003')).toBe(3)
    expect(late('PE0002002')).toBe(5)
    expect(late('PE0002003')).toBe(-10)
    expect(late('PE0003001')).toBe(0)
    expect(late('PE0003002')).toBe(1)
    expect(p.find((x) => x.participantId === 'PE0002002')?.extra).toMatchObject({
      dueDate: '2026-12-09',
      daysLate: '5',
      iblStatus: 'Permitido'
    })
  })

  it('0 días de atraso está en zona, aunque el Excel diga "Atraso" (se reporta la diferencia)', () => {
    expect(result.mismatchSample).toContainEqual(
      expect.objectContaining({
        indicatorId: 'cartas_presentacion',
        fcpCode: 'PE0003',
        ours: false,
        excel: true
      })
    )
  })
})

describe('actualizaciones', () => {
  it('patrocinados: 18 meses en zona, 19 "Atraso", 30 "Atraso Excesivo"', () => {
    const p = pendingsOf('act_patrocinados')
    const of = (id: string): (typeof p)[number] | undefined => p.find((x) => x.participantId === id)
    expect(of('PE0001006')?.outOfZone).toBe(false)
    expect(of('PE0001005')).toMatchObject({ outOfZone: true, delay: { value: 19, unit: 'months' } })
    expect(of('PE0002004')).toMatchObject({ outOfZone: true, severe: true })
    expect(of('PE0002004')?.extra?.level).toBe('Atraso Excesivo')
  })

  it('no patrocinados (TODO Q1): "No Patrocinado", vacío y "None"; descarta estados desconocidos', () => {
    const ids = pendingsOf('act_no_patrocinados')
      .map((p) => p.participantId)
      .sort()
    expect(ids).toEqual(['PE0003003', 'PE0003004', 'PE0004003'])
    expect(result.skippedByReason).toContainEqual({
      indicatorId: 'act_no_patrocinados',
      reason: 'Estado del patrocinio no reconocido',
      count: 1
    })
  })
})

describe('regalos', () => {
  it('74 días en zona; Project Gift sin ID queda a nivel FCP', () => {
    const p = pendingsOf('regalos')
    expect(p.find((x) => x.participantId === 'PE0002005')?.outOfZone).toBe(false)
    const project = p.filter((x) => x.participantId === null)
    expect(project).toHaveLength(2)
    expect(project.find((x) => x.outOfZone)?.fcpCode).toBe('PE0003')
  })
})

describe('fecha de corte', () => {
  it('con una fecha de corte posterior, hay más fuera de zona', () => {
    const later = run(CUTOFF + 40)
    const total = later.pendings.filter((p) => p.outOfZone).length
    expect(total).toBeGreaterThan(FIXTURE_EXPECTED.totalOutOfZone)
  })
})
