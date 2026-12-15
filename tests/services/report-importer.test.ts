import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_ZONES } from '@shared/domain/defaults'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
import { ReportMetaSchema, SnapshotSchema } from '@shared/domain/schemas'
import { createDataSpace } from '../../src/main/services/data-space'
import { ReportImporter } from '../../src/main/services/report-importer'
import {
  listReports,
  readJson,
  reportPaths,
  spacePaths
} from '../../src/main/services/shared-store'
import { FIXTURE_EXPECTED, buildFixtureWorkbook } from '../fixtures/generate-fixture'

const settings = { zones: DEFAULT_ZONES, enabledIndicators: [...INDICATOR_IDS] }

let dir: string
let root: string
let file: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ind-import-'))
  root = await createDataSpace(
    dir,
    { username: 'ana', machine: 'pc-a', displayName: 'Ana' },
    '0.1.0'
  )
  file = join(dir, 'Reporte_Indicadores.xlsx')
  await writeFile(file, buildFixtureWorkbook())
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('ReportImporter', () => {
  it('vista previa con la fecha de corte pedida, y recálculo con otra', async () => {
    const importer = new ReportImporter()
    const preview = await importer.previewFile(file, settings, FIXTURE_EXPECTED.cutoffDate)
    expect(preview).toMatchObject({
      fileName: 'Reporte_Indicadores.xlsx',
      cutoffDate: '2026-12-14',
      totalOutOfZone: FIXTURE_EXPECTED.totalOutOfZone,
      fcpsWithOutOfZone: FIXTURE_EXPECTED.fcpsWithOutOfZone,
      canPublish: true
    })
    const later = importer.recompute(preview.previewId, '2027-03-01', settings)
    expect(later.cutoffDate).toBe('2027-03-01')
    expect(later.totalOutOfZone).toBeGreaterThan(preview.totalOutOfZone)
  })

  it('publica snapshot y meta válidos; el reporte aparece en la lista', async () => {
    const importer = new ReportImporter()
    const preview = await importer.previewFile(file, settings, FIXTURE_EXPECTED.cutoffDate)
    const meta = await importer.publish(
      preview.previewId,
      { root, by: 'ana' },
      new Date('2026-12-14T15:30:00.000Z')
    )

    expect(meta.id).toMatch(/^2026-12-14T15-30-00Z_[a-z0-9]{6}$/)
    expect(meta.cutoffDate).toBe('2026-12-14')
    expect(meta.outOfZoneByIndicator).toMatchObject({ no_escriben: 3, regalos: 2 })

    const paths = reportPaths(spacePaths(root), meta.id)
    expect(await readJson(paths.meta, ReportMetaSchema)).toEqual(meta)
    const snapshot = await readJson(paths.snapshot, SnapshotSchema)
    expect(snapshot.pendings.filter((p) => p.outOfZone)).toHaveLength(
      FIXTURE_EXPECTED.totalOutOfZone
    )
    expect(snapshot.fcps.map((f) => f.code)).toContain('PE0099')

    const { reports } = await listReports(spacePaths(root))
    expect(reports.map((r) => r.id)).toEqual([meta.id])
    expect((await readdir(join(spacePaths(root).reports, meta.id))).sort()).toEqual([
      'meta.json',
      'snapshot.json'
    ])

    // La vista previa ya se usó.
    await expect(importer.publish(preview.previewId, { root, by: 'ana' })).rejects.toMatchObject({
      code: 'not_found'
    })
  })

  it('no publica si hay errores bloqueantes', async () => {
    const broken = join(dir, 'Sin_regalos.xlsx')
    await writeFile(broken, buildFixtureWorkbook({ omitSheet: 'Regalos' }))
    const importer = new ReportImporter()
    const preview = await importer.previewFile(broken, settings)
    expect(preview.canPublish).toBe(false)
    await expect(importer.publish(preview.previewId, { root, by: 'ana' })).rejects.toMatchObject({
      code: 'invalid_input'
    })
  })

  it('rechaza archivos que no son .xlsx o no existen', async () => {
    const importer = new ReportImporter()
    await expect(importer.previewFile(join(dir, 'a.csv'), settings)).rejects.toMatchObject({
      code: 'invalid_input'
    })
    await expect(importer.previewFile(join(dir, 'no.xlsx'), settings)).rejects.toMatchObject({
      code: 'not_found'
    })
    await writeFile(join(dir, 'roto.xlsx'), 'esto no es un excel')
    await expect(importer.previewFile(join(dir, 'roto.xlsx'), settings)).rejects.toMatchObject({
      code: 'invalid_input'
    })
  })
})
