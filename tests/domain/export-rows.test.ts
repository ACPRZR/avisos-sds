import { describe, expect, it } from 'vitest'
import { buildState } from '@shared/domain/build-state'
import { defaultManifest, defaultSettings, defaultTemplates } from '@shared/domain/defaults'
import { pendingRows, progressRows } from '@shared/domain/export-rows'
import type { Pending } from '@shared/domain/types'

const stamp = { by: 'ana', at: '2026-12-01T10:00:00.000Z' }
const p = (
  indicatorId: Pending['indicatorId'],
  fcpCode: string,
  participantId: string | null,
  extra: Partial<Pending> = {}
): Pending => ({ indicatorId, fcpCode, participantId, outOfZone: true, ...extra })
const pendings: Pending[] = [
  p('regalos', 'PE0002', null, { delay: { value: 90, unit: 'days' } }),
  p('no_escriben', 'PE0001', 'PE0001001', { delay: { value: 9, unit: 'months' } }),
  p('no_escriben', 'PE0001', 'PE0001002', { delay: { value: 20, unit: 'months' }, severe: true }),
  { ...p('regalos', 'PE0001', 'PE0001003'), outOfZone: false }
]
const state = buildState({
  identity: { username: 'ana', machine: 'pc-a' },
  localDisplayName: 'Ana',
  appVersion: '0.1.0',
  manifest: defaultManifest('0.1.0', stamp),
  settings: defaultSettings(stamp),
  templates: defaultTemplates(stamp).templates,
  users: [],
  reports: [],
  events: [],
  fcpDirectory: [
    { code: 'PE0001', name: '', pf: 'PF 1', sds: 'SDS 1', zona: 'Norte' },
    { code: 'PE0002', name: '', pf: 'PF 2', sds: 'SDS 1', zona: 'Sur' }
  ],
  pendings,
  sync: { lastDataChangeAt: null, conflicts: [], skippedLines: 0 },
  now: '2026-12-15T10:00:00.000Z'
})

describe('pendingRows (T070)', () => {
  it('solo fuera de zona, ordenados por FCP, indicador y atraso; sin nombres', () => {
    const rows = pendingRows(state, pendings, { fcpCodes: 'all', indicators: 'all' })
    expect(rows.map((r) => [r.FCP, r['ID participante'], r.Atraso, r.Unidad])).toEqual([
      ['PE0001', 'PE0001002', 20, 'meses'],
      ['PE0001', 'PE0001001', 9, 'meses'],
      ['PE0002', '(a nivel FCP)', 90, 'días']
    ])
    expect(rows[0]).toMatchObject({ PF: 'PF 1', Zona: 'Norte', 'Atraso excesivo': 'Sí' })
    expect(Object.keys(rows[0])).not.toContain('Nombre')
  })

  it('respeta las FCP y el indicador elegidos', () => {
    const rows = pendingRows(state, pendings, { fcpCodes: ['PE0002'], indicators: ['regalos'] })
    expect(rows).toHaveLength(1)
    expect(pendingRows(state, pendings, { fcpCodes: 'all', indicators: ['regalos'] })).toHaveLength(
      1
    )
  })

  it('avance: solo FCP con aviso (aquí ninguna)', () => {
    expect(progressRows(state, { fcpCodes: 'all', indicators: 'all' })).toEqual([])
  })
})
