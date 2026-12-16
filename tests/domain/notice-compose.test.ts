import { describe, expect, it } from 'vitest'
import { buildState, type BuildStateInput } from '@shared/domain/build-state'
import { defaultManifest, defaultSettings, defaultTemplates } from '@shared/domain/defaults'
import {
  buildPhoto,
  composeNotice,
  formatNoticeDate,
  formatReportDate,
  participantLines,
  participantNoticeLines
} from '@shared/domain/notice-compose'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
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

function state(events: AppEvent[] = [], snap: Snapshot = snapshot): ReturnType<typeof buildState> {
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
    fcpDirectory: snap.fcps,
    pendings: snap.pendings,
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
      '¡Hola, prójimo! Le saluda Ana, asociado de apoyo de la zona Norte 😊\n' +
        'Revisando los pendientes de cada FCP, notamos que a la fecha, la PE0001 tiene los siguientes:\n' +
        '\n' +
        '• Participantes que no escriben: 2\n• Regalos: 2\n' +
        '\n' +
        'Le pido su apoyo para avanzar con los pendientes y hacerme saber si necesita soporte en algún proceso, estoy para servirle 🙌'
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
      '• Regalos: 2\nParticipantes:\n• PE0001001 (No escriben, Regalos)\n\nLe pido'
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
    expect(bad?.message).toMatch(/^¡Hola, prójimo!/)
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

// ── Aviso por participante (FR-124, 16-dic). IDs inventados (ZZ…): el repositorio es público. ──
describe('aviso por participante (FR-124)', () => {
  const ID = 'ZZ900100703'
  const p = (
    indicatorId: Pending['indicatorId'],
    outOfZone: boolean,
    delay: number,
    unit: 'days' | 'months',
    extra?: Record<string, string>,
    more: Partial<Pending> = {}
  ): Pending => ({
    indicatorId,
    fcpCode: 'ZZ9001',
    participantId: ID,
    outOfZone,
    delay: { value: delay, unit },
    ...(extra ? { extra } : {}),
    ...more
  })
  const pSnap: Snapshot = {
    v: 1,
    reportId: REPORT,
    fcps: [{ code: 'ZZ9001', name: 'FCP Z', pf: 'PF Z', sds: 'S', zona: 'Norte' }],
    pendings: [
      p('cartas_relacionales', true, 35, 'days', {
        letterId: 'C0000000002',
        dueDate: '2026-11-09'
      }),
      p('cartas_relacionales', true, 120, 'days', {
        letterId: 'C0000000001',
        dueDate: '2026-08-16'
      }),
      p('cartas_relacionales', false, -10, 'days', {
        letterId: 'C0000000003',
        dueDate: '2026-12-24'
      }),
      p('no_escriben', true, 9, 'months', { name: 'No debe salir' }),
      p('act_patrocinados', true, 23, 'months', { lastReviewDate: '2025-01-12' }, { severe: true }),
      p('regalos', false, 45, 'days', { giftType: 'Patrocinio', giftSubType: 'Cumpleaños' }),
      { ...p('no_escriben', true, 12, 'months'), participantId: 'ZZ900100999' }
    ]
  }
  const LINES = [
    '• No escribe hace 9 meses',
    '• Cartas relacionales: 2 en atraso, 1 por vencer',
    '   – Carta C0000000001: venció el 16 de agosto (120 días de atraso)',
    '   – Carta C0000000002: venció el 9 de noviembre (35 días de atraso)',
    '   – Carta C0000000003: vence el 24 de diciembre',
    '• Actualización: última revisión el 12 de enero de 2025 (23 meses, atraso excesivo)',
    '• Regalo por vencer: abierto hace 45 días (Cumpleaños)'
  ].join('\n')
  const all = { enabled: INDICATOR_IDS, cutoff: '2026-12-14' }

  it('una línea por indicador con su dato clave: primero lo atrasado, luego lo por vencer', () => {
    const r = participantNoticeLines(pSnap, 'ZZ9001', ID, all)
    expect(r.lines).toBe(LINES)
    expect(r.cases).toBe(6)
    expect(r.late).toEqual({ no_escriben: 1, cartas_relacionales: 2, act_patrocinados: 1 })
    expect(r.lines).not.toContain('No debe salir')
  })

  it('hasta 5 cartas y "y N más"; sin datos de un reporte anterior; regalos varios; vence hoy', () => {
    const letters = [1, 2, 3, 4, 5, 6, 7].map((n) => p('cartas_presentacion', true, n * 10, 'days'))
    const r = participantNoticeLines(
      {
        pendings: [
          ...letters,
          p('cartas_relacionales', false, 0, 'days', { letterId: 'C0000000009' }),
          p('regalos', true, 80, 'days', {
            giftType: 'Familia de Niño Patrocinado',
            giftSubType: 'General'
          }),
          p('regalos', false, 40, 'days'),
          p('act_no_patrocinados', false, 17, 'months')
        ]
      },
      'ZZ9001',
      ID,
      all
    )
    expect(r.lines).toBe(
      [
        '• Cartas de presentación: 7 en atraso',
        '   – Carta: venció el 5 de octubre (70 días de atraso)',
        '   – Carta: venció el 15 de octubre (60 días de atraso)',
        '   – Carta: venció el 25 de octubre (50 días de atraso)',
        '   – Carta: venció el 4 de noviembre (40 días de atraso)',
        '   – Carta: venció el 14 de noviembre (30 días de atraso)',
        '   – y 2 más',
        '• Regalos: 1 en atraso, 1 por vencer',
        '   – Familia de Niño Patrocinado: abierto hace 80 días',
        '   – Regalo: abierto hace 40 días (por vencer)',
        '• Cartas relacionales: 1 por vencer',
        '   – Carta C0000000009: vence hoy',
        '• Actualización por vencer: 17 meses desde la última revisión'
      ].join('\n')
    )
  })

  it('respeta los indicadores apagados y otra FCP', () => {
    expect(
      participantNoticeLines(pSnap, 'ZZ9001', ID, {
        enabled: ['no_escriben'],
        cutoff: '2026-12-14'
      }).lines
    ).toBe('• No escribe hace 9 meses')
    expect(participantNoticeLines(pSnap, 'PE0001', ID, all).cases).toBe(0)
  })

  it('formatNoticeDate: el año solo si no es el del reporte', () => {
    expect(formatNoticeDate('2026-08-14', '2026-12-14')).toBe('14 de agosto')
    expect(formatNoticeDate('2025-01-12', '2026-12-14')).toBe('12 de enero de 2025')
  })

  it('composeNotice: plantilla propia, sin el resumen de la FCP', () => {
    const s = state([contact('987654321')], pSnap)
    const n = composeNotice({
      state: s,
      snapshot: pSnap,
      fcpCode: 'ZZ9001',
      participantId: ID,
      now: NOW
    })
    expect(n?.message).toBe(
      '¡Hola, prójimo! Estamos revisando los atrasos de la FCP y notamos lo siguiente sobre el participante ZZ900100703:\n\n' +
        LINES +
        '\n\n¿Podría comentarnos si el participante se encuentra asistiendo con regularidad al programa? En caso requiera usted de apoyo para regularizar algún pendiente, no dude en contactarme'
    )
    expect(n).toMatchObject({ participantId: ID, templateId: 'participante', cases: 6 })
    // El aviso por FCP sigue con su plantilla.
    const fcp = composeNotice({ state: s, snapshot: pSnap, fcpCode: 'ZZ9001', now: NOW })
    expect(fcp).toMatchObject({ participantId: null, templateId: 'default' })
    expect(fcp?.message).toMatch(/^¡Hola, prójimo! Le saluda Ana/)
    // Participante sin pendientes en el reporte → null.
    expect(
      composeNotice({
        state: s,
        snapshot: pSnap,
        fcpCode: 'ZZ9001',
        participantId: 'ZZ900155555',
        now: NOW
      })
    ).toBeNull()
  })

  it('se registra por participante: no es el "último aviso" de la FCP; la advertencia es por participante', () => {
    const sent: AppEvent = {
      ...base('2026-12-13T13:00:00.000Z'),
      type: 'notice_sent',
      fcpCode: 'ZZ9001',
      participantId: ID,
      phone: '51987654321',
      templateId: 'participante',
      message: 'Hola',
      photo: buildPhoto(pSnap, 'ZZ9001', ID)
    }
    const s = state([sent], pSnap)
    expect(s.fcps.find((f) => f.code === 'ZZ9001')?.lastNotice).toBeNull()
    expect(s.notices[0]?.participantId).toBe(ID)
    const again = composeNotice({
      state: s,
      snapshot: pSnap,
      fcpCode: 'ZZ9001',
      participantId: ID,
      now: NOW
    })
    expect(again?.recent).toEqual({ at: '2026-12-13T13:00:00.000Z', byName: 'luis' })
    const other = composeNotice({ state: s, snapshot: pSnap, fcpCode: 'ZZ9001', now: NOW })
    expect(other?.recent).toBeNull()
  })

  it('buildPhoto por participante: solo sus casos atrasados', () => {
    expect(buildPhoto(pSnap, 'ZZ9001', ID)).toEqual({
      reportId: REPORT,
      keys: [
        `cartas_relacionales|${ID}`,
        `cartas_relacionales|${ID}`,
        `no_escriben|${ID}`,
        `act_patrocinados|${ID}`
      ],
      fcpLevel: {}
    })
  })
})
