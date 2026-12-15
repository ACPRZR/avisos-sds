import { describe, expect, it } from 'vitest'
import { buildState, type BuildStateInput } from '@shared/domain/build-state'
import { defaultManifest, defaultSettings, defaultTemplates } from '@shared/domain/defaults'
import { compareReports, computeNoticeProgress } from '@shared/domain/progress'
import type { AppEvent, Pending, ReportMeta } from '@shared/domain/types'

const R1 = '2026-12-07T10-00-00Z_aaaaaa'
const R2 = '2026-12-14T10-00-00Z_bbbbbb'
const out = (
  indicatorId: Pending['indicatorId'],
  participantId: string | null,
  fcpCode = 'PE0001'
): Pending => ({
  indicatorId,
  fcpCode,
  participantId,
  outOfZone: true
})

const photo = {
  reportId: R1,
  keys: ['no_escriben|PE0001001', 'no_escriben|PE0001002', 'regalos|PE0001003'],
  fcpLevel: { regalos: 3 }
}
const notice = { id: 'n1', fcpCode: 'PE0001', photo }

describe('computeNoticeProgress (T060)', () => {
  it('espera el próximo reporte si el actual es el de la foto (o no hay ninguno)', () => {
    expect(computeNoticeProgress(notice, null)).toEqual({
      status: 'waiting',
      noticeId: 'n1',
      baseline: 6
    })
    expect(computeNoticeProgress(notice, { reportId: R1, pendings: [] }).status).toBe('waiting')
  })

  it('cuenta resueltos por clave y a nivel FCP por cantidad; ignora otras FCP', () => {
    const p = computeNoticeProgress(notice, {
      reportId: R2,
      pendings: [
        out('no_escriben', 'PE0001002'), // sigue
        out('regalos', null), // quedan 1 de 3 a nivel FCP
        out('no_escriben', 'PE0002001', 'PE0002') // otra FCP: no cuenta
      ]
    })
    expect(p).toMatchObject({ status: 'measured', baseline: 6, resolved: 4, reportId: R2 })
    if (p.status !== 'measured') throw new Error('debía medirse')
    expect(p.ratio).toBeCloseTo(4 / 6)
    expect(p.byIndicator).toEqual({
      no_escriben: { baseline: 2, resolved: 1 },
      regalos: { baseline: 4, resolved: 3 }
    })
  })

  it('un pendiente que ya no está fuera de zona cuenta como resuelto', () => {
    const p = computeNoticeProgress(
      {
        id: 'n',
        fcpCode: 'PE0001',
        photo: { reportId: R1, keys: ['no_escriben|PE0001001'], fcpLevel: {} }
      },
      { reportId: R2, pendings: [{ ...out('no_escriben', 'PE0001001'), outOfZone: false }] }
    )
    expect(p).toMatchObject({ status: 'measured', resolved: 1, ratio: 1 })
  })
})

describe('compareReports (T061)', () => {
  it('resueltos, nuevos y ahora por indicador', () => {
    const r = compareReports(
      {
        reportId: R1,
        pendings: [
          out('no_escriben', 'A'),
          out('no_escriben', 'B'),
          out('regalos', null),
          out('regalos', null)
        ]
      },
      {
        reportId: R2,
        pendings: [out('no_escriben', 'B'), out('no_escriben', 'C'), out('regalos', null)]
      }
    )
    expect(r).toMatchObject({ before: 4, resolved: 2, added: 1, now: 3, ratio: 0.5 })
    expect(r.byIndicator).toEqual([
      { id: 'no_escriben', before: 2, resolved: 1, added: 1, now: 2 },
      { id: 'regalos', before: 2, resolved: 1, added: 0, now: 1 }
    ])
  })
})

describe('buildState: avance, notas y versiones (T061, T059, T064)', () => {
  const stamp = { by: 'ana', at: '2026-12-01T10:00:00.000Z' }
  const meta = (id: string, loadedAt: string): ReportMeta => ({
    v: 1,
    id,
    loadedAt,
    loadedBy: 'ana',
    sourceFileName: 'r.xlsx',
    countsByIndicator: {},
    fcpCount: 1,
    skippedRows: 0
  })
  let seq = 0
  const base = (
    at: string,
    by = 'luis'
  ): { v: 1; id: string; at: string; by: string; machine: string } => ({
    v: 1,
    id: `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`,
    at,
    by,
    machine: 'pc-b'
  })
  const sent: AppEvent = {
    ...base('2026-12-08T10:00:00.000Z'),
    type: 'notice_sent',
    fcpCode: 'PE0001',
    phone: '51987654321',
    templateId: 'default',
    message: 'Hola',
    photo
  }
  const voided: AppEvent = {
    ...base('2026-12-09T10:00:00.000Z'),
    type: 'notice_sent',
    fcpCode: 'PE0001',
    phone: '51987654321',
    templateId: 'default',
    message: 'Hola otra vez',
    photo: { ...photo, keys: [] }
  }
  const input = (events: AppEvent[]): BuildStateInput => ({
    identity: { username: 'ana', machine: 'pc-a' },
    localDisplayName: 'Ana',
    appVersion: '0.1.0',
    manifest: defaultManifest('0.1.0', stamp),
    settings: defaultSettings(stamp),
    templates: defaultTemplates(stamp).templates,
    users: [{ username: 'ana', displayName: 'Ana', role: 'admin', active: true }],
    reports: [meta(R1, '2026-12-07T10:00:00.000Z'), meta(R2, '2026-12-14T10:00:00.000Z')],
    events,
    fcpDirectory: [{ code: 'PE0001', name: '' }],
    pendings: [out('no_escriben', 'PE0001002')],
    previous: {
      reportId: R1,
      pendings: [out('no_escriben', 'PE0001001'), out('no_escriben', 'PE0001002')]
    },
    revs: { templates: 3, users: 2 },
    prefs: { reduceEffects: true },
    sync: { lastDataChangeAt: null, conflicts: [], skippedLines: 0 },
    now: '2026-12-15T10:00:00.000Z'
  })

  it('el avance usa el último aviso NO anulado y el reporte actual', () => {
    const s = buildState(
      input([
        sent,
        voided,
        {
          ...base('2026-12-09T11:00:00.000Z'),
          type: 'notice_voided',
          noticeId: voided.id,
          reason: 'Error'
        }
      ])
    )
    const fcp = s.fcps.find((f) => f.code === 'PE0001')
    expect(fcp?.lastNotice?.id).toBe(sent.id)
    expect(fcp?.progress).toMatchObject({ status: 'measured', baseline: 6, resolved: 5 })
    expect(s.progress).toMatchObject({ before: 2, resolved: 1, now: 1 })
    expect(s.revs).toEqual({ settings: 1, templates: 3, users: 2 })
    expect(s.prefs.reduceEffects).toBe(true)
  })

  it('notas de la más reciente a la más antigua, con nombre; personas conocidas', () => {
    const s = buildState(
      input([
        {
          ...base('2026-12-10T10:00:00.000Z'),
          type: 'note_added',
          fcpCode: 'PE0001',
          text: 'Primera'
        },
        {
          ...base('2026-12-11T10:00:00.000Z', 'eva'),
          type: 'note_added',
          fcpCode: 'PE0001',
          text: 'Segunda'
        }
      ])
    )
    expect(s.fcps[0].notes.map((n) => n.text)).toEqual(['Segunda', 'Primera'])
    expect(s.knownUsers.map((u) => u.username).sort()).toEqual(['ana', 'eva', 'luis'])
  })
})
