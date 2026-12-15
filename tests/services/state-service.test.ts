import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newId } from '@shared/domain/ids'
import type { AppState } from '@shared/domain/types'
import { createDataSpace } from '../../src/main/services/data-space'
import { EventLog } from '../../src/main/services/event-log'
import { spacePaths } from '../../src/main/services/shared-store'
import { StateService } from '../../src/main/services/state-service'

let dir: string
let root: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ind-state-'))
  root = await createDataSpace(
    dir,
    { username: 'ana', machine: 'pc-a', displayName: 'Ana' },
    '0.1.0'
  )
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

function service(username: string, onState = vi.fn<(s: AppState) => void>()): StateService {
  return new StateService({
    root,
    identity: { username, machine: 'pc-x' },
    appVersion: '0.1.0',
    getLocalDisplayName: () => null,
    onState
  })
}

describe('StateService', () => {
  it('arma el estado: el creador es admin y otra persona es gestor', async () => {
    expect((await service('ana').reload()).me.role).toBe('admin')
    expect((await service('luis').reload()).me.role).toBe('gestor')
  })

  it('refleja el perfil guardado como evento', async () => {
    const svc = service('luis')
    expect((await svc.reload()).profile).toBeNull()
    await new EventLog(spacePaths(root).events, { username: 'luis', machine: 'pc-x' }).append({
      v: 1,
      id: newId(),
      at: new Date().toISOString(),
      by: 'luis',
      machine: 'pc-x',
      type: 'profile_updated',
      displayName: 'Luis',
      areaFcpCodes: 'all'
    })
    const s = await svc.reload()
    expect(s.profile).toEqual({ displayName: 'Luis', areaFcpCodes: 'all' })
    expect(s.me.displayName).toBe('Luis')
  })

  it('solo avisa (onState) cuando el estado cambia', async () => {
    const onState = vi.fn<(s: AppState) => void>()
    const svc = service('ana', onState)
    await svc.reload()
    await svc.reload()
    expect(onState).toHaveBeenCalledTimes(1)
  })

  it('si settings.json llega dañado, sigue con la última versión válida', async () => {
    const svc = service('ana')
    const before = await svc.reload()
    await writeFile(spacePaths(root).settings, '{"v":1,')
    const after = await svc.reload()
    expect(after.settings).toEqual(before.settings)
  })

  it('detecta copias en conflicto', async () => {
    await writeFile(join(spacePaths(root).config, 'settings-PC-SDS-01.json'), '{}')
    expect((await service('ana').reload()).sync.conflicts).toEqual([
      'config/settings-PC-SDS-01.json'
    ])
  })

  it('recargas simultáneas no se pisan', async () => {
    const svc = service('ana')
    const results = await Promise.all([svc.reload(), svc.reload(), svc.reload()])
    expect(results.every((s) => s.me.username === 'ana')).toBe(true)
  })
})
