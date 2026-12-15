import { describe, expect, it } from 'vitest'
import { isoToDay } from '@shared/domain/dates'
import { DEFAULT_ZONES } from '@shared/domain/defaults'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
import { runImport } from '@shared/domain/import'
import { DatabaseReportSource } from '../../src/main/services/database'

/**
 * SC-009 con la base REAL avisos_sds (opcional, T082). No corre por defecto: necesita PostgreSQL
 * con el corte del 14-dic cargado y la contraseña en pgpass.conf. Para correrla, en PowerShell:
 *   $env:INDICADORES_DB='1'; npm test
 * (servidor, puerto, base y usuario: INDICADORES_DB_HOST/PORT/NAME/USER; por defecto
 *  localhost:5432/avisos_sds con el usuario postgres). Solo compara totales: ningún nombre ni ID.
 * Los números son los mismos de la prueba del Excel real (spec §6.1): la base tiene que dar igual.
 */
const enabled = process.env['INDICADORES_DB'] === '1'

describe.skipIf(!enabled)('Base real avisos_sds, corte del 14-dic (SC-009)', () => {
  it('da los mismos fuera de zona por indicador que el Excel de ese día', async () => {
    const source = new DatabaseReportSource({
      host: process.env['INDICADORES_DB_HOST'] ?? 'localhost',
      port: Number(process.env['INDICADORES_DB_PORT'] ?? 5432),
      database: process.env['INDICADORES_DB_NAME'] ?? 'avisos_sds',
      user: process.env['INDICADORES_DB_USER'] ?? 'postgres'
    })
    const cutoff = (await source.listCutoffs()).find((c) => c.cutoffDate === '2026-12-14')
    expect(cutoff, 'la base no tiene el corte 2026-12-14').toBeDefined()

    const { raw, cutoffDate } = await source.load(cutoff!.id)
    const result = runImport(raw, {
      cutoffDay: isoToDay(cutoffDate) as number,
      settings: { zones: DEFAULT_ZONES, enabledIndicators: [...INDICATOR_IDS] }
    })
    const byId = Object.fromEntries(result.summaries.map((s) => [s.id, s]))
    console.table(
      result.summaries.map(({ id, rows, outOfZone, severe, fcpLevelOutOfZone, skipped }) => ({
        id,
        rows,
        outOfZone,
        severe,
        fcpLevelOutOfZone,
        skipped
      }))
    )

    expect(raw.source).toBe('database')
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
    expect(result.fcps.length).toBe(293)
  }, 60_000)
})
