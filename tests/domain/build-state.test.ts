import { describe, expect, it } from 'vitest'
import {
  buildState,
  compareEvents,
  resolveProfile,
  resolveRole,
  type BuildStateInput
} from '@shared/domain/build-state'
import { defaultManifest, defaultSettings, defaultTemplates } from '@shared/domain/defaults'
import type { AppEvent, ReportMeta, UserEntry } from '@shared/domain/types'

const stamp = { by: 'ana', at: '2026-12-01T10:00:00.000Z' }

let seq = 0
function profileEvent(
  by: string,
  at: string,
  displayName: string,
  machine = 'pc-a',
  id?: string
): AppEvent {
  seq++
  return {
    v: 1,
    id: id ?? `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    at,
    by,
    machine,
    type: 'profile_updated',
    displayName,
    areaFcpCodes: 'all'
  }
}

function report(id: string, loadedAt: string): ReportMeta {
  return {
    v: 1,
    id,
    loadedAt,
    loadedBy: 'ana',
    sourceFileName: 'r.xlsx',
    countsByIndicator: {},
    fcpCount: 0,
    skippedRows: 0
  }
}

function input(overrides: Partial<BuildStateInput> = {}): BuildStateInput {
  return {
    identity: { username: 'ana', machine: 'pc-a' },
    localDisplayName: null,
    appVersion: '0.1.0',
    manifest: defaultManifest('0.1.0', stamp),
    settings: defaultSettings(stamp),
    templates: defaultTemplates(stamp).templates,
    users: [],
    reports: [],
    events: [],
    fcpDirectory: [],
    pendings: [],
    sync: { lastDataChangeAt: null, conflicts: [], skippedLines: 0 },
    now: '2026-12-14T12:00:00.000Z',
    ...overrides
  }
}

describe('resolveRole', () => {
  const users: UserEntry[] = [
    { username: 'ana', displayName: 'Ana', role: 'admin', active: true },
    { username: 'luis', displayName: 'Luis', role: 'admin', active: false }
  ]

  it('usa users.json; quien no está es gestor; un admin inactivo es gestor', () => {
    expect(resolveRole(users, 'ana')).toBe('admin')
    expect(resolveRole(users, 'maria')).toBe('gestor')
    expect(resolveRole(users, 'luis')).toBe('gestor')
  })
})

describe('resolveProfile', () => {
  it('gana el más reciente, aunque venga de otra PC', () => {
    const events = [
      profileEvent('ana', '2026-12-02T10:00:00.000Z', 'Ana nueva', 'laptop'),
      profileEvent('ana', '2026-12-01T10:00:00.000Z', 'Ana vieja', 'pc-a')
    ]
    expect(resolveProfile(events, 'ana')?.displayName).toBe('Ana nueva')
  })

  it('si la hora empata, desempata por id', () => {
    const at = '2026-12-02T10:00:00.000Z'
    const events = [
      profileEvent('ana', at, 'Gana', 'pc-a', 'ffffffff-0000-4000-8000-000000000000'),
      profileEvent('ana', at, 'Pierde', 'pc-b', '00000000-0000-4000-8000-000000000000')
    ]
    expect(resolveProfile(events, 'ana')?.displayName).toBe('Gana')
  })

  it('ignora perfiles de otras personas y devuelve null si no hay', () => {
    expect(resolveProfile([profileEvent('luis', stamp.at, 'Luis')], 'ana')).toBeNull()
  })
})

describe('compareEvents', () => {
  it('compara fechas como fechas (con y sin milisegundos)', () => {
    const a = { at: '2026-12-01T10:00:00Z', id: 'b' }
    const b = { at: '2026-12-01T10:00:00.500Z', id: 'a' }
    expect(compareEvents(a, b)).toBeLessThan(0)
  })
})

describe('buildState', () => {
  it('ordena los reportes y marca el actual y el anterior', () => {
    const s = buildState(
      input({
        reports: [
          report('2026-11-01T10-00-00Z_aaaaaa', '2026-11-01T10:00:00.000Z'),
          report('2026-12-10T10-00-00Z_bbbbbb', '2026-12-10T10:00:00.000Z'),
          report('2026-11-20T10-00-00Z_cccccc', '2026-11-20T10:00:00.000Z')
        ]
      })
    )
    expect(s.reports.map((r) => r.id.slice(0, 10))).toEqual([
      '2026-12-10',
      '2026-11-20',
      '2026-11-01'
    ])
    expect(s.current?.id).toMatch(/^2026-12-10/)
    expect(s.previous?.id).toMatch(/^2026-11-20/)
  })

  it('sin reportes: actual y anterior en null', () => {
    const s = buildState(input())
    expect(s.current).toBeNull()
    expect(s.previous).toBeNull()
  })

  it('nombre visible: perfil > users.json > ajuste local > usuario', () => {
    const users: UserEntry[] = [
      { username: 'ana', displayName: 'Ana (users)', role: 'admin', active: true }
    ]
    expect(buildState(input()).me.displayName).toBe('ana')
    expect(buildState(input({ localDisplayName: 'Ana local' })).me.displayName).toBe('Ana local')
    expect(buildState(input({ localDisplayName: 'Ana local', users })).me.displayName).toBe(
      'Ana (users)'
    )
    expect(
      buildState(input({ users, events: [profileEvent('ana', stamp.at, 'Ana perfil')] })).me
        .displayName
    ).toBe('Ana perfil')
  })

  it('solo lectura cuando la app es más antigua que minAppVersion (T026)', () => {
    expect(buildState(input()).sync.readOnly).toBe(false)
    const s = buildState(input({ manifest: defaultManifest('0.2.0', stamp) }))
    expect(s.sync.readOnly).toBe(true)
    expect(s.sync.minAppVersion).toBe('0.2.0')
  })

  it('pasa los datos de sincronización tal cual', () => {
    const s = buildState(
      input({
        sync: {
          lastDataChangeAt: stamp.at,
          conflicts: ['config/settings-pc-a.json'],
          skippedLines: 2
        }
      })
    )
    expect(s.sync.conflicts).toEqual(['config/settings-pc-a.json'])
    expect(s.sync.skippedLines).toBe(2)
    expect(s.sync.lastDataChangeAt).toBe(stamp.at)
  })
})

describe('buildState: avisos y contactos (T046)', () => {
  const ev = (
    at: string,
    by: string
  ): { v: 1; id: string; at: string; by: string; machine: string } => ({
    v: 1,
    id: `00000000-0000-4000-9000-${String(++seq).padStart(12, '0')}`,
    at,
    by,
    machine: 'pc-a'
  })
  const sent = (at: string, by: string, fcpCode: string): AppEvent => ({
    ...ev(at, by),
    type: 'notice_sent',
    fcpCode,
    phone: '51987654321',
    templateId: 'default',
    message: 'Hola',
    photo: {
      reportId: '2026-12-14T10-00-00Z_aaaaaa',
      keys: ['regalos|PE0001001'],
      fcpLevel: { regalos: 2 }
    }
  })
  const directory = [
    { code: 'PE0001', name: 'FCP 1', pf: 'PF 1', sds: 'SDS 1', zona: 'Norte' },
    { code: 'PE0002', name: 'FCP 2', pf: 'PF 2', sds: 'SDS 1', zona: 'Norte' }
  ]

  it('último aviso, días desde el aviso, contacto y nombre del perfil', () => {
    const first = sent('2026-12-10T09:00:00.000Z', 'luis', 'PE0001')
    const s = buildState(
      input({
        fcpDirectory: directory,
        events: [
          profileEvent('luis', '2026-12-01T09:00:00.000Z', 'Luis Pérez'),
          first,
          {
            ...ev('2026-12-11T09:00:00.000Z', 'luis'),
            type: 'contact_updated',
            fcpCode: 'PE0001',
            contactName: 'Rosa',
            phone: '51911111111'
          }
        ]
      })
    )
    const pe1 = s.fcps.find((f) => f.code === 'PE0001')
    expect(pe1?.lastNotice).toEqual({
      id: first.id,
      at: first.at,
      by: 'luis',
      byName: 'Luis Pérez'
    })
    expect(pe1?.daysSinceNotice).toBe(4)
    expect(pe1?.contact).toMatchObject({ name: 'Rosa', phone: '51911111111' })
    expect(s.fcps.find((f) => f.code === 'PE0002')).toMatchObject({
      lastNotice: null,
      daysSinceNotice: null,
      contact: null
    })
    expect(s.notices[0].photo).toEqual({ reportId: '2026-12-14T10-00-00Z_aaaaaa', cases: 3 })
  })

  it('un aviso anulado no cuenta como último aviso; un aviso "del futuro" cuenta como de hoy', () => {
    const voided = sent('2026-12-12T09:00:00.000Z', 'luis', 'PE0001')
    const future = sent('2026-12-14T12:03:00.000Z', 'luis', 'PE0002')
    const s = buildState(
      input({
        fcpDirectory: directory,
        events: [
          voided,
          future,
          {
            ...ev('2026-12-12T10:00:00.000Z', 'luis'),
            type: 'notice_voided',
            noticeId: voided.id,
            reason: 'Error'
          }
        ]
      })
    )
    expect(s.notices.find((n) => n.id === voided.id)?.voided?.reason).toBe('Error')
    expect(s.fcps.find((f) => f.code === 'PE0001')?.lastNotice).toBeNull()
    expect(s.fcps.find((f) => f.code === 'PE0002')?.daysSinceNotice).toBe(0)
  })
})
