import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isoToDay } from '@shared/domain/dates'
import { DEFAULT_ZONES } from '@shared/domain/defaults'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
import { runImport } from '@shared/domain/import'
import { readWorkbook } from '../../src/main/services/report-source'

/**
 * SC-005 con el Excel REAL (opcional). No corre por defecto: el archivo tiene datos personales y
 * nunca entra al repositorio. Para correrla, en PowerShell:
 *   $env:INDICADORES_REAL_XLSX='C:\ruta\Reporte Indicadores v2.xlsx'; npm test
 * Compara contra la tabla de spec §6.1 (reporte del 14-dic-2026, fecha de corte 2026-12-14).
 * Solo se imprimen y comparan totales: ningún nombre ni ID.
 */
const file = process.env['INDICADORES_REAL_XLSX']

describe.skipIf(!file)('Excel real del 14-dic (SC-005)', () => {
  it('los fuera de zona coinciden con spec §6.1 y con la columna Indicador del Excel', () => {
    const raw = readWorkbook(readFileSync(file as string))
    const result = runImport(raw, {
      cutoffDay: isoToDay('2026-12-14') as number,
      settings: { zones: DEFAULT_ZONES, enabledIndicators: [...INDICATOR_IDS] }
    })
    const byId = Object.fromEntries(result.summaries.map((s) => [s.id, s]))
    console.table(
      result.summaries.map(
        ({ id, rows, outOfZone, severe, fcpLevelOutOfZone, skipped, mismatches }) => ({
          id,
          rows,
          outOfZone,
          severe,
          fcpLevelOutOfZone,
          skipped,
          mismatches
        })
      )
    )

    expect(result.errors).toEqual([])
    expect(byId.no_escriben.outOfZone).toBe(1175)
    expect(byId.cartas_presentacion.outOfZone).toBe(206)
    expect(byId.cartas_relacionales.outOfZone).toBe(7364)
    expect(byId.act_patrocinados.outOfZone).toBe(4910)
    expect(byId.act_patrocinados.severe).toBe(580)
    expect(byId.act_no_patrocinados.outOfZone).toBe(293)
    expect(byId.act_no_patrocinados.severe).toBe(14)
    expect(byId.regalos.outOfZone).toBe(615)
    expect(byId.regalos.fcpLevelOutOfZone).toBe(46)
    expect(result.summaries.reduce((n, s) => n + s.outOfZone, 0)).toBe(14563)
    expect(result.summaries.reduce((n, s) => n + s.mismatches, 0)).toBe(0)
    expect(result.fcps.length).toBeGreaterThanOrEqual(293)
  })
})
