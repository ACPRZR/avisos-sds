import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assertAdmin, resolveIdentity } from '../../src/main/services/identity'
import { LocalSettingsStore } from '../../src/main/services/local-settings'

const system = { username: 'APerez', hostname: 'LAPTOP-07' }
const env = { INDICADORES_USER: 'Ana Prueba', INDICADORES_MACHINE: 'PC A' }

describe('resolveIdentity', () => {
  it('usa el usuario y la PC del sistema, limpios', () => {
    expect(resolveIdentity({ allowDevOverrides: false, env, system })).toEqual({
      username: 'aperez',
      machine: 'laptop-07'
    })
  })

  it('solo en desarrollo acepta INDICADORES_USER e INDICADORES_MACHINE', () => {
    expect(resolveIdentity({ allowDevOverrides: true, env, system })).toEqual({
      username: 'ana-prueba',
      machine: 'pc-a'
    })
  })

  it('sin variables, en desarrollo también usa el sistema', () => {
    expect(resolveIdentity({ allowDevOverrides: true, env: {}, system })).toEqual({
      username: 'aperez',
      machine: 'laptop-07'
    })
  })
})

describe('assertAdmin', () => {
  it('deja pasar a un admin y frena a un gestor', () => {
    expect(() => assertAdmin('admin')).not.toThrow()
    expect(() => assertAdmin('gestor')).toThrow(expect.objectContaining({ code: 'forbidden' }))
  })
})

describe('LocalSettingsStore', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'ind-local-'))
  })
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('sin archivo o con archivo dañado usa los valores por defecto', async () => {
    const file = join(dir, 'local-settings.json')
    expect((await new LocalSettingsStore(file).load()).dataFolder).toBeNull()
    await writeFile(file, 'no es json')
    expect((await new LocalSettingsStore(file).load()).reduceEffects).toBe(false)
  })

  it('guarda los cambios y los vuelve a leer', async () => {
    const file = join(dir, 'local-settings.json')
    const store = new LocalSettingsStore(file)
    await store.load()
    await store.update({ dataFolder: 'C:\\OneDrive\\Equipo', displayName: 'Ana' })
    const again = await new LocalSettingsStore(file).load()
    expect(again.dataFolder).toBe('C:\\OneDrive\\Equipo')
    expect(again.displayName).toBe('Ana')
  })
})
