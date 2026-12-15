import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { AppError } from '@shared/errors'
import { buildState } from '@shared/domain/build-state'
import { defaultManifest, defaultSettings, defaultTemplates } from '@shared/domain/defaults'
import type { AppState, Role } from '@shared/domain/types'
import { createHandler, type HandlerDeps } from '../../src/main/ipc/handler'

const stamp = { by: 'ana', at: '2026-12-14T10:00:00.000Z' }
const trusted = { senderFrame: { url: 'file:///app/index.html#/setup' } }

function state(role: Role, minAppVersion = '0.1.0'): AppState {
  return buildState({
    identity: { username: 'ana', machine: 'pc-a' },
    localDisplayName: null,
    appVersion: '0.1.0',
    manifest: defaultManifest(minAppVersion, stamp),
    settings: defaultSettings(stamp),
    templates: defaultTemplates(stamp).templates,
    users: [{ username: 'ana', displayName: 'Ana', role, active: true }],
    reports: [],
    events: [],
    fcpDirectory: [],
    pendings: [],
    sync: { lastDataChangeAt: null, conflicts: [], skippedLines: 0 },
    now: '2026-12-14T12:00:00.000Z'
  })
}

function deps(s: AppState | null = state('admin')): HandlerDeps {
  return { isTrustedUrl: (url) => url.startsWith('file:///app/'), getState: () => s, log: vi.fn() }
}

const sum = z.tuple([z.number(), z.number()])

describe('createHandler', () => {
  it('devuelve { ok: true, data } con argumentos válidos', async () => {
    const h = createHandler('t:sum', sum, ([a, b]) => a + b, deps())
    expect(await h(trusted, 2, 3)).toEqual({ ok: true, data: 5 })
  })

  it('rechaza argumentos inválidos sin ejecutar la acción', async () => {
    const fn = vi.fn()
    const h = createHandler('t:sum', sum, fn, deps())
    expect(await h(trusted, 'dos', 3)).toMatchObject({
      ok: false,
      error: { code: 'invalid_input' }
    })
    expect(fn).not.toHaveBeenCalled()
  })

  it('rechaza pedidos de un origen que no es la app', async () => {
    const h = createHandler('t:sum', sum, ([a, b]) => a + b, deps())
    expect(await h({ senderFrame: { url: 'https://otro.sitio/' } }, 1, 1)).toMatchObject({
      ok: false,
      error: { code: 'untrusted_sender' }
    })
    expect(await h({ senderFrame: null }, 1, 1)).toMatchObject({
      ok: false,
      error: { code: 'untrusted_sender' }
    })
  })

  it('en solo lectura bloquea las escrituras pero no las lecturas (T026)', async () => {
    const d = deps(state('admin', '9.0.0'))
    const write = createHandler('t:write', z.tuple([]), () => 'escrito', d, { write: true })
    const read = createHandler('t:read', z.tuple([]), () => 'leído', d)
    const res = await write(trusted)
    expect(res).toMatchObject({ ok: false, error: { code: 'read_only' } })
    expect(!res.ok && res.error.message).toContain('9.0.0')
    expect(await read(trusted)).toEqual({ ok: true, data: 'leído' })
  })

  it('las acciones de admin rechazan a un gestor (FR-072)', async () => {
    const h = createHandler('t:admin', z.tuple([]), () => 'ok', deps(state('gestor')), {
      admin: true
    })
    expect(await h(trusted)).toMatchObject({ ok: false, error: { code: 'forbidden' } })
    const h2 = createHandler('t:admin', z.tuple([]), () => 'ok', deps(state('admin')), {
      admin: true
    })
    expect(await h2(trusted)).toEqual({ ok: true, data: 'ok' })
  })

  it('una escritura sin espacio configurado pide configurar', async () => {
    const h = createHandler('t:write', z.tuple([]), () => 'x', deps(null), { write: true })
    expect(await h(trusted)).toMatchObject({ ok: false, error: { code: 'not_configured' } })
  })

  it('pasa los AppError tal cual y oculta los errores inesperados', async () => {
    const d = deps()
    const known = createHandler(
      't:k',
      z.tuple([]),
      () => {
        throw new AppError('space_exists', 'Ya existe.')
      },
      d
    )
    expect(await known(trusted)).toEqual({
      ok: false,
      error: { code: 'space_exists', message: 'Ya existe.' }
    })

    const unknown = createHandler(
      't:u',
      z.tuple([]),
      () => {
        throw new Error('C:\\Users\\ana\\secreto.json')
      },
      d
    )
    const res = await unknown(trusted)
    expect(res).toMatchObject({ ok: false, error: { code: 'unexpected' } })
    expect(JSON.stringify(res)).not.toContain('secreto')
    expect(d.log).toHaveBeenCalledWith('ipc_unexpected', { channel: 't:u', error: 'Error' })
  })
})
