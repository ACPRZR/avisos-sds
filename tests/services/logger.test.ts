import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createLogger, sanitize } from '../../src/main/services/logger'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ind-logs-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 150))

describe('logger (T073, FR-091)', () => {
  it('sanitize: deja números y códigos; omite nombres, teléfonos e ID', () => {
    expect(
      sanitize({
        count: 3,
        reason: 'snapshot_unreadable',
        name: 'María López',
        phone: '51987654321',
        participant: 'PE000100001',
        fcp: 'PE0001'
      })
    ).toEqual({
      count: 3,
      reason: 'snapshot_unreadable',
      name: '[omitido]',
      phone: '[omitido]',
      participant: '[omitido]',
      fcp: 'PE0001'
    })
  })

  it('escribe una línea JSON por evento en el archivo del mes', async () => {
    const log = createLogger(dir, { now: () => new Date('2026-12-15T10:00:00Z') })
    log('reload_failed')
    log('event_lines_skipped', { count: 2, who: 'Ana Pérez' })
    await settle()
    const text = await readFile(join(dir, 'indicadores-2026-12.log'), 'utf8')
    const lines = text
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l))
    expect(lines).toEqual([
      { at: '2026-12-15T10:00:00.000Z', code: 'reload_failed' },
      { at: '2026-12-15T10:00:00.000Z', code: 'event_lines_skipped', count: 2, who: '[omitido]' }
    ])
  })

  it('conserva solo los últimos 6 meses', async () => {
    for (const m of ['01', '02', '03', '04', '05', '06', '07', '08'])
      await writeFile(join(dir, `indicadores-2026-${m}.log`), '')
    createLogger(dir)
    await settle()
    expect((await readdir(dir)).sort()).toEqual(
      ['03', '04', '05', '06', '07', '08'].map((m) => `indicadores-2026-${m}.log`)
    )
  })
})
