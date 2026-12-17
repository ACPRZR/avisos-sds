import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { z } from 'zod'
import { defaultTemplates } from '@shared/domain/defaults'
import { IPC } from '@shared/ipc-contract'
import { registerConfig } from '../../src/main/ipc/config'
import type { AppContext } from '../../src/main/context'
import { spacePaths, writeJsonAtomic } from '../../src/main/services/shared-store'

/** Prueba de T064: control de `rev` al guardar la configuración (sin Electron). */

type Handler = (args: readonly unknown[]) => Promise<unknown>
let dir: string
let handlers: Map<string, Handler>
let local: { reduceEffects: boolean; networkFolderMode: boolean }
const reload = vi.fn(async () => null)
const restartWatcher = vi.fn(async () => undefined)

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ind-config-'))
  handlers = new Map()
  local = { reduceEffects: false, networkFolderMode: false }
  reload.mockClear()
  restartWatcher.mockClear()
  const ctx = {
    spaceRoot: dir,
    deps: { identity: { username: 'ana', machine: 'pc-a' } },
    local: {
      get current() {
        return local
      },
      update: async (p: Partial<typeof local>) => Object.assign(local, p)
    },
    reload,
    restartWatcher
  } as unknown as AppContext
  registerConfig(ctx, (channel, schema, fn) => {
    handlers.set(channel, (args) =>
      Promise.resolve(fn((schema as z.ZodType).parse(args) as never, {} as never))
    )
  })
  const stamp = { by: 'ana', at: '2026-12-01T10:00:00.000Z' }
  await writeJsonAtomic(spacePaths(dir).templates, defaultTemplates(stamp))
  await writeJsonAtomic(spacePaths(dir).users, {
    v: 1,
    rev: 4,
    updatedBy: 'ana',
    updatedAt: stamp.at,
    users: [{ username: 'ana', displayName: 'Ana', role: 'admin', active: true }]
  })
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const call = (channel: string, ...args: unknown[]): Promise<unknown> => handlers.get(channel)!(args)
const readRev = async (file: string): Promise<number> =>
  JSON.parse(await readFile(file, 'utf8')).rev as number

describe('config.* (T064)', () => {
  const template = { id: 'default', name: 'Aviso', body: 'Hola {contacto}', isDefault: true }
  const forParticipant = {
    id: 'participante',
    name: 'Aviso por participante',
    body: '{pendientes_participante}',
    isDefault: false,
    kind: 'participant' as const
  }

  it('guarda con la rev esperada y la sube en 1', async () => {
    await call(IPC.config.saveTemplates, [template, forParticipant], 1)
    expect(await readRev(spacePaths(dir).templates)).toBe(2)
    expect(reload).toHaveBeenCalled()
  })

  it('si otra persona guardó antes (rev distinta), NO sobrescribe y avisa', async () => {
    await expect(
      call(IPC.config.saveTemplates, [template, forParticipant], 7)
    ).rejects.toMatchObject({
      code: 'conflict'
    })
    expect(await readRev(spacePaths(dir).templates)).toBe(1)
  })

  it('FR-124: sin la plantilla del aviso por participante no se guarda', async () => {
    await expect(call(IPC.config.saveTemplates, [template], 1)).rejects.toMatchObject({
      code: 'invalid_input'
    })
    await expect(
      call(IPC.config.saveTemplates, [template, { ...forParticipant, isDefault: true }], 1)
    ).rejects.toMatchObject({ code: 'invalid_input' })
  })

  it('no se puede quedar sin admin activo', async () => {
    await expect(
      call(
        IPC.config.saveUsers,
        [{ username: 'ana', displayName: 'Ana', role: 'gestor', active: true }],
        4
      )
    ).rejects.toMatchObject({ code: 'invalid_input' })
    await call(
      IPC.config.saveUsers,
      [
        { username: 'ana', displayName: 'Ana', role: 'gestor', active: true },
        { username: 'luis', displayName: 'Luis', role: 'admin', active: true }
      ],
      4
    )
    expect(await readRev(spacePaths(dir).users)).toBe(5)
  })

  it('exige exactamente una plantilla por defecto', async () => {
    await expect(
      call(IPC.config.saveTemplates, [{ ...template, isDefault: false }], 1)
    ).rejects.toMatchObject({ code: 'invalid_input' })
  })

  it('setLocal guarda "Reducir efectos" de esta PC', async () => {
    await call(IPC.config.setLocal, { reduceEffects: true })
    expect(local.reduceEffects).toBe(true)
    expect(restartWatcher).not.toHaveBeenCalled()
  })

  it('setLocal con "Modo carpeta de red" vuelve a crear el vigilante solo si cambia (T052)', async () => {
    await call(IPC.config.setLocal, { networkFolderMode: true })
    expect(local.networkFolderMode).toBe(true)
    expect(restartWatcher).toHaveBeenCalledTimes(1)
    await call(IPC.config.setLocal, { networkFolderMode: true })
    expect(restartWatcher).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('setLocal rechaza un ajuste vacío o desconocido', async () => {
    // El esquema rechaza al validar (de forma síncrona en este arnés): se envuelve en una promesa.
    const attempt = (patch: object): Promise<unknown> =>
      Promise.resolve().then(() => call(IPC.config.setLocal, patch))
    await expect(attempt({})).rejects.toThrow()
    await expect(attempt({ dataFolder: 'C:/otra' })).rejects.toThrow()
    expect(reload).not.toHaveBeenCalled()
  })
})
