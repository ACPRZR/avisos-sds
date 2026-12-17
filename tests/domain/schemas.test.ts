import { describe, expect, it } from 'vitest'
import {
  AppEventSchema,
  LocalSettingsSchema,
  ManifestSchema,
  SettingsSchema,
  TemplatesSchema,
  UsersSchema
} from '@shared/domain/schemas'
import {
  defaultManifest,
  defaultSettings,
  defaultTemplates,
  initialUsers
} from '@shared/domain/defaults'

const stamp = { by: 'ana', at: '2026-12-14T10:00:00.000Z' }
const base = {
  v: 1,
  id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  at: stamp.at,
  by: 'ana',
  machine: 'pc-a'
}

describe('valores por defecto', () => {
  it('cumplen sus esquemas', () => {
    expect(ManifestSchema.parse(defaultManifest('0.1.0', stamp))).toBeTruthy()
    expect(SettingsSchema.parse(defaultSettings(stamp))).toBeTruthy()
    expect(TemplatesSchema.parse(defaultTemplates(stamp))).toBeTruthy()
    expect(
      UsersSchema.parse(initialUsers({ username: 'ana', displayName: 'Ana' }, stamp))
    ).toBeTruthy()
  })

  it('usan las reglas de zona de spec §6.1', () => {
    const s = defaultSettings(stamp)
    expect(s.zones.no_escriben).toEqual({ kind: 'months_gt', limit: 7 })
    expect(s.zones.act_patrocinados).toEqual({
      kind: 'months_since_review',
      limit: 18,
      severeLimit: 23
    })
    expect(s.zones.regalos).toEqual({ kind: 'days_open_gt', limit: 74 })
    expect(s.urgency).toEqual({ weightBreadth: 0.5, weightVolume: 0.5, minIntensity: 0.3 })
  })

  it('el creador queda como admin', () => {
    const u = initialUsers({ username: 'ana', displayName: 'Ana' }, stamp)
    expect(u.users).toEqual([{ username: 'ana', displayName: 'Ana', role: 'admin', active: true }])
  })
})

describe('ManifestSchema', () => {
  it('rechaza una versión mal escrita o un usuario con caracteres no permitidos', () => {
    expect(ManifestSchema.safeParse({ ...defaultManifest('1.0', stamp) }).success).toBe(false)
    expect(
      ManifestSchema.safeParse({ ...defaultManifest('1.0.0', stamp), createdBy: 'Ana López' })
        .success
    ).toBe(false)
  })
})

describe('SettingsSchema', () => {
  it('acepta zonas parciales (indicador nuevo sin regla)', () => {
    const s = defaultSettings(stamp)
    const zones = { ...s.zones }
    delete zones.regalos
    expect(SettingsSchema.safeParse({ ...s, zones }).success).toBe(true)
  })

  it('rechaza pesos fuera de 0–1 y reglas desconocidas', () => {
    const s = defaultSettings(stamp)
    expect(
      SettingsSchema.safeParse({ ...s, urgency: { ...s.urgency, weightBreadth: 2 } }).success
    ).toBe(false)
    expect(
      SettingsSchema.safeParse({ ...s, zones: { regalos: { kind: 'otra', limit: 1 } } }).success
    ).toBe(false)
  })
})

describe('AppEventSchema', () => {
  it('lee un profile_updated con "todas" o con una lista', () => {
    const a = AppEventSchema.parse({
      ...base,
      type: 'profile_updated',
      displayName: 'Ana',
      areaFcpCodes: 'all'
    })
    expect(a.type).toBe('profile_updated')
    const b = AppEventSchema.parse({
      ...base,
      type: 'profile_updated',
      displayName: 'Ana',
      areaFcpCodes: ['PE0749']
    })
    expect(b.type === 'profile_updated' && b.areaFcpCodes).toEqual(['PE0749'])
  })

  it('rechaza tipos desconocidos, ids que no son UUID y v distinto de 1', () => {
    expect(AppEventSchema.safeParse({ ...base, type: 'otro' }).success).toBe(false)
    expect(
      AppEventSchema.safeParse({
        ...base,
        id: 'x',
        type: 'note_added',
        fcpCode: 'PE1',
        text: 'hola'
      }).success
    ).toBe(false)
    expect(
      AppEventSchema.safeParse({ ...base, v: 2, type: 'note_added', fcpCode: 'PE1', text: 'hola' })
        .success
    ).toBe(false)
  })

  it('valida el teléfono del aviso (solo dígitos)', () => {
    const notice = {
      ...base,
      type: 'notice_sent',
      fcpCode: 'PE0749',
      phone: '51987654321',
      templateId: 'default',
      message: 'Hola',
      photo: {
        reportId: '2026-12-10T15-30-00Z_k3f9qa',
        keys: ['no_escriben|PE0749001'],
        fcpLevel: {}
      }
    }
    expect(AppEventSchema.safeParse(notice).success).toBe(true)
    expect(AppEventSchema.safeParse({ ...notice, phone: '+51 987' }).success).toBe(false)
  })
})

describe('LocalSettingsSchema', () => {
  it('completa los campos que faltan con valores por defecto', () => {
    expect(LocalSettingsSchema.parse({})).toEqual({
      v: 1,
      dataFolder: null,
      displayName: null,
      reduceEffects: false,
      networkFolderMode: false,
      lastSeenReportId: null,
      windowBounds: null,
      database: null
    })
  })

  it('la conexión a la base (US11) no lleva contraseña y valida sus campos', () => {
    const ok = { host: 'localhost', port: 5432, database: 'avisos_sds', user: 'postgres' }
    expect(LocalSettingsSchema.parse({ database: ok }).database).toEqual(ok)
    expect(
      LocalSettingsSchema.parse({ database: { ...ok, password: 'x' } }).database
    ).not.toHaveProperty('password')
    expect(() => LocalSettingsSchema.parse({ database: { ...ok, port: 70000 } })).toThrow()
    expect(() => LocalSettingsSchema.parse({ database: { ...ok, host: 'a b;c' } })).toThrow()
    expect(() => LocalSettingsSchema.parse({ database: { ...ok, database: "x'; drop" } })).toThrow()
  })
})
