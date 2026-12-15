import { describe, expect, it } from 'vitest'
import { buildState, type BuildStateInput } from '@shared/domain/build-state'
import { defaultManifest, defaultSettings, defaultTemplates } from '@shared/domain/defaults'
import {
  buildPhoto,
  composeNotice,
  formatReportDate,
  participantLines
} from '@shared/domain/notice-compose'
import type { AppEvent, Pending, ReportMeta, Snapshot } from '@shared/domain/types'

const stamp = { by: 'ana', at: '2026-12-01T10:00:00.000Z' }
const REPORT = '2026-12-14T10-00-00Z_aaaaaa'
const NOW = '2026-12-14T12:00:00.000Z'

const pending = (
  indicatorId: Pending['indicatorId'],
  participantId: string | null,
  outOfZone = true,
  fcpCode = 'PE0001'
): Pending => ({ indicatorId, fcpCode, participantId, outOfZone })

const snapshot: Snapshot = {
  v: 1,
  reportId: REPORT,
  fcps: [{ code: 'PE0001', name: 'FCP 1', pf: 'PF 1', sds: 'S', zona: 'Norte' }],
  pendings: [
    pending('no_escriben', 'PE0001001'),
    pending('no_escriben', 'PE0001002'),
    pending('regalos', 'PE0001001'),
    pending('regalos', null),
    pending('cartas_presentacion', 'PE0001009', false)
  ]
}

const meta: ReportMeta = {
  v: 1,
  id: REPORT,
  loadedAt: '2026-12-14T10:00:00.000Z',
  loadedBy: 'ana',
  sourceFileName: 'r.xlsx',
  countsByIndicator: {},
  fcpCount: 1,
  skippedRows: 0,
  cutoffDate: '2026-12-14'
}

let seq = 0
const base = (at: string): { v: 1; id: string; at: string; by: string; machine: string } => ({
  v: 1,
  id: `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`,
  at,
  by: 'luis',
  machine: 'pc-b'
})
const contact = (phone: string, name = 'Rosa'): AppEvent => ({
  ...base('2026-12-10T10:00:00.000Z'),
  type: 'contact_updated',
  fcpCode: 'PE0001',
  contactName: name,
  phone
})

function state(events: AppEvent[] = []): ReturnType<typeof buildState> {
  const input: BuildStateInput = {
    identity: { username: 'ana', machine: 'pc-a' },
    localDisplayName: 'Ana',
    appVersion: '0.1.0',
    manifest: defaultManifest('0.1.0', stamp),
    settings: defaultSettings(stamp),
    templates: defaultTemplates(stamp).templates,
    users: [],
    reports: [meta],
    events,
    fcpDirectory: snapshot.fcps,
    pendings: snapshot.pendings,
    sync: { lastDataChangeAt: null, conflicts: [], skippedLines: 0 },
    now: NOW
  }
  return buildState(input)
}

describe('composeNotice (T047)', () => {
  it('arma el mensaje con la plantilla por defecto y el número normalizado', () => {
    const p = composeNotice({
      state: state([contact('987 654 321')]),
      snapshot,
      fcpCode: 'PE0001',
      now: NOW
    })
    expect(p?.phone).toBe('51987654321')
    expect(p?.phoneProblem).toBeNull()
    expect(p?.cases).toBe(4)
    expect(p?.message).toBe(
      'Hola Rosa, le saluda Ana del equipo SDS.\n' +
        'Según el reporte del 14 de diciembre de 2026, el FCP PE0001 tiene 4 pendientes:\n' +
        '• No escriben: 2\n• Regalos: 2\n' +
        '¿Nos ayuda a ponerlos al día? ¡Gracias!'
    )
  })

  it('agrega los participantes elegidos debajo del detalle', () => {
    const p = composeNotice({
      state: state([contact('987654321')]),
      snapshot,
      fcpCode: 'PE0001',
      participantIds: ['PE0001001', 'PE0009999'],
      now: NOW
    })
    expect(p?.message).toContain(
      '• Regalos: 2\nParticipantes:\n• PE0001001 (No escriben, Regalos)\n¿Nos'
    )
    expect(p?.message).not.toContain('PE0009999')
  })

  it('sin contacto o con número inválido explica el problema', () => {
    expect(composeNotice({ state: state(), snapshot, fcpCode: 'PE0001', now: NOW })).toMatchObject({
      phone: null,
      phoneProblem: 'Esta FCP todavía no tiene número de contacto.'
    })
    const bad = composeNotice({
      state: state([contact('12345')]),
      snapshot,
      fcpCode: 'PE0001',
      now: NOW
    })
    expect(bad?.phone).toBeNull()
    expect(bad?.phoneProblem).toMatch(/no parece válido/)
    expect(bad?.message).toMatch(/^Hola Rosa,/)
  })

  it('advierte si hubo un aviso dentro de los días configurados (3)', () => {
    const notice = (at: string): AppEvent => ({
      ...base(at),
      type: 'notice_sent',
      fcpCode: 'PE0001',
      phone: '51987654321',
      templateId: 'default',
      message: 'Hola',
      photo: { reportId: REPORT, keys: [], fcpLevel: {} }
    })
    const recent = composeNotice({
      state: state([notice('2026-12-12T13:00:00.000Z')]),
      snapshot,
      fcpCode: 'PE0001',
      now: NOW
    })
    expect(recent?.recent).toEqual({ at: '2026-12-12T13:00:00.000Z', byName: 'luis' })
    const old = composeNotice({
      state: state([notice('2026-12-10T11:00:00.000Z')]),
      snapshot,
      fcpCode: 'PE0001',
      now: NOW
    })
    expect(old?.recent).toBeNull()
  })

  it('FCP desconocida → null', () => {
    expect(composeNotice({ state: state(), snapshot, fcpCode: 'PE0999', now: NOW })).toBeNull()
  })
})

describe('foto y utilidades', () => {
  it('buildPhoto: claves por participante y conteo a nivel FCP; ignora los que están en zona', () => {
    expect(buildPhoto(snapshot, 'PE0001')).toEqual({
      reportId: REPORT,
      keys: ['no_escriben|PE0001001', 'no_escriben|PE0001002', 'regalos|PE0001001'],
      fcpLevel: { regalos: 1 }
    })
  })

  it('participantLines respeta el orden elegido y quita repetidos', () => {
    expect(participantLines(snapshot, 'PE0001', ['PE0001002', 'PE0001001', 'PE0001002'])).toBe(
      '• PE0001002 (No escriben)\n• PE0001001 (No escriben, Regalos)'
    )
  })

  it('participantLines incluye a quien solo tiene casos por vencer, marcados así', () => {
    expect(participantLines(snapshot, 'PE0001', ['PE0001009'])).toBe(
      '• PE0001009 (Cartas de presentación por vencer)'
    )
  })

  it('formatReportDate en español', () => {
    expect(formatReportDate('2026-12-14')).toBe('14 de diciembre de 2026')
  })
})
