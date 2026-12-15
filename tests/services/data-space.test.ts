import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ManifestSchema,
  SettingsSchema,
  TemplatesSchema,
  UsersSchema
} from '@shared/domain/schemas'
import { createDataSpace, inspectFolder, openDataSpace } from '../../src/main/services/data-space'
import { readJson, spacePaths } from '../../src/main/services/shared-store'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ind-space-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const creator = { username: 'ana', machine: 'pc-a', displayName: 'Ana' }

describe('createDataSpace', () => {
  it('crea la estructura de plan §4.1 con archivos válidos y al creador como admin', async () => {
    const root = await createDataSpace(dir, creator, '0.1.0', new Date('2026-12-14T10:00:00.000Z'))
    const paths = spacePaths(root)

    expect(root).toBe(join(dir, 'Indicadores-datos'))
    expect((await readdir(root)).sort()).toEqual(['config', 'events', 'manifest.json', 'reports'])
    const manifest = await readJson(paths.manifest, ManifestSchema)
    expect(manifest).toMatchObject({
      minAppVersion: '0.1.0',
      createdBy: 'ana',
      createdAt: '2026-12-14T10:00:00.000Z'
    })
    expect((await readJson(paths.users, UsersSchema)).users).toEqual([
      { username: 'ana', displayName: 'Ana', role: 'admin', active: true }
    ])
    expect((await readJson(paths.settings, SettingsSchema)).countryCode).toBe('51')
    expect((await readJson(paths.templates, TemplatesSchema)).templates[0].isDefault).toBe(true)
  })

  it('no sobrescribe un espacio existente', async () => {
    await createDataSpace(dir, creator, '0.1.0')
    await expect(createDataSpace(dir, creator, '0.1.0')).rejects.toMatchObject({
      code: 'space_exists'
    })
  })
})

describe('inspectFolder', () => {
  it('dice si la carpeta tiene un espacio', async () => {
    expect(await inspectFolder(dir)).toEqual({ folder: dir, hasSpace: false })
    await createDataSpace(dir, creator, '0.1.0')
    expect(await inspectFolder(dir)).toEqual({ folder: dir, hasSpace: true })
  })

  it('si eligieron la propia carpeta Indicadores-datos, usa la carpeta que la contiene', async () => {
    await createDataSpace(dir, creator, '0.1.0')
    expect(await inspectFolder(join(dir, 'Indicadores-datos'))).toEqual({
      folder: dir,
      hasSpace: true
    })
  })
})

describe('openDataSpace', () => {
  it('abre un espacio válido', async () => {
    await createDataSpace(dir, creator, '0.1.0')
    expect((await openDataSpace(dir)).manifest.createdBy).toBe('ana')
  })

  it('explica si no hay espacio o si está dañado', async () => {
    await expect(openDataSpace(dir)).rejects.toMatchObject({ code: 'space_not_found' })
    await createDataSpace(dir, creator, '0.1.0')
    await writeFile(spacePaths(join(dir, 'Indicadores-datos')).manifest, '{"v":9}')
    await expect(openDataSpace(dir)).rejects.toMatchObject({ code: 'space_invalid' })
  })
})
