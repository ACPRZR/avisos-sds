import { describe, expect, it } from 'vitest'
import {
  buildNoticeViews,
  daysBetween,
  lastNoticeByFcp,
  resolveContacts
} from '@shared/domain/notices'
import type { AppEvent, Role, UserEntry } from '@shared/domain/types'

let n = 0
const id = (): string => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
const base = (
  by: string,
  at: string
): { v: 1; id: string; at: string; by: string; machine: string } => ({
  v: 1,
  id: id(),
  at,
  by,
  machine: 'pc'
})

const notice = (
  by: string,
  at: string,
  fcpCode = 'PE0001'
): Extract<AppEvent, { type: 'notice_sent' }> => ({
  ...base(by, at),
  type: 'notice_sent',
  fcpCode,
  phone: '51987654321',
  templateId: 'default',
  message: 'Hola',
  photo: { reportId: '2026-12-14T10-00-00Z_aaaaaa', keys: ['no_escriben|PE0001001'], fcpLevel: {} }
})
const voidOf = (by: string, at: string, noticeId: string): AppEvent => ({
  ...base(by, at),
  type: 'notice_voided',
  noticeId,
  reason: 'No se envió'
})

const users: UserEntry[] = [
  { username: 'ana', displayName: 'Ana', role: 'admin', active: true },
  { username: 'luis', displayName: 'Luis', role: 'gestor', active: true },
  { username: 'eva', displayName: 'Eva', role: 'gestor', active: true }
]
const roleOf = (u: string): Role => users.find((x) => x.username === u)?.role ?? 'gestor'

describe('avisos (T046)', () => {
  it('ordena del más reciente al más antiguo, con nombre visible', () => {
    const a = notice('luis', '2026-12-10T10:00:00.000Z')
    const b = notice('eva', '2026-12-12T10:00:00.000Z')
    const views = buildNoticeViews([a, b], users, roleOf)
    expect(views.map((v) => v.byName)).toEqual(['Eva', 'Luis'])
  })

  it('solo vale la anulación del autor o de un admin', () => {
    const a = notice('luis', '2026-12-10T10:00:00.000Z')
    const b = notice('luis', '2026-12-11T10:00:00.000Z', 'PE0002')
    const c = notice('luis', '2026-12-12T10:00:00.000Z', 'PE0003')
    const views = buildNoticeViews(
      [
        a,
        b,
        c,
        voidOf('luis', '2026-12-13T10:00:00.000Z', a.id),
        voidOf('eva', '2026-12-13T10:00:00.000Z', b.id),
        voidOf('ana', '2026-12-13T10:00:00.000Z', c.id)
      ],
      users,
      roleOf
    )
    const byFcp = Object.fromEntries(views.map((v) => [v.fcpCode, v.voided?.byName ?? null]))
    expect(byFcp).toEqual({ PE0001: 'Luis', PE0002: null, PE0003: 'Ana' })
  })

  it('el último aviso por FCP no cuenta los anulados', () => {
    const old = notice('luis', '2026-12-10T10:00:00.000Z')
    const recent = notice('eva', '2026-12-12T10:00:00.000Z')
    const views = buildNoticeViews(
      [old, recent, voidOf('eva', '2026-12-12T11:00:00.000Z', recent.id)],
      users,
      roleOf
    )
    expect(lastNoticeByFcp(views).get('PE0001')?.id).toBe(old.id)
  })

  it('daysBetween cuenta días completos', () => {
    expect(daysBetween('2026-12-10T10:00:00.000Z', '2026-12-12T09:00:00.000Z')).toBe(1)
  })
})

describe('resolveContacts (gana el más reciente)', () => {
  it('se queda con el último cambio y guarda el historial', () => {
    const events: AppEvent[] = [
      {
        ...base('luis', '2026-12-10T10:00:00.000Z'),
        type: 'contact_updated',
        fcpCode: 'PE0001',
        contactName: 'Ana R.',
        phone: '51911111111'
      },
      {
        ...base('eva', '2026-12-11T10:00:00.000Z'),
        type: 'contact_updated',
        fcpCode: 'PE0001',
        contactName: 'Ana Ruiz',
        phone: '51922222222'
      }
    ]
    const c = resolveContacts(events).get('PE0001')
    expect(c?.current).toMatchObject({ name: 'Ana Ruiz', phone: '51922222222', updatedBy: 'eva' })
    expect(c?.history.map((h) => h.updatedBy)).toEqual(['eva', 'luis'])
  })
})
