import { appendFile, copyFile, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppEvent, Identity } from '@shared/domain/types'
import { EventLog, readAllEvents } from '../../src/main/services/event-log'

/**
 * US6 — varias personas a la vez (T054). Con "un archivo, un escritor" cada persona + PC agrega líneas
 * solo en su carpeta; los demás solo leen. Aquí se comprueba que eso aguanta escrituras simultáneas.
 */

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ind-concurrency-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const ana: Identity = { username: 'ana', machine: 'pc-a' }
const luis: Identity = { username: 'luis', machine: 'pc-b' }
const N = 500

/** UUID predecible por persona + PC y número (así se sabe exactamente cuáles deben aparecer). */
const PREFIX: Record<string, string> = {
  'ana@pc-a': 'aaaaaaaa',
  'luis@pc-b': 'bbbbbbbb',
  'ana@laptop-7': 'cccccccc'
}
function uuid(writer: Identity, i: number): string {
  return `${PREFIX[`${writer.username}@${writer.machine}`]}-0000-4000-8000-${String(i).padStart(12, '0')}`
}

/** Evento sintético (datos inventados). */
function note(writer: Identity, i: number): AppEvent {
  const ms = String(i % 1000).padStart(3, '0')
  return {
    v: 1,
    id: uuid(writer, i),
    at: `2026-12-14T10:${String(Math.floor(i / 60) % 60).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}.${ms}Z`,
    by: writer.username,
    machine: writer.machine,
    type: 'note_added',
    fcpCode: 'PE9001',
    text: `nota ${i}`
  }
}

async function lineCount(file: string): Promise<number> {
  return (await readFile(file, 'utf8')).split('\n').filter((l) => l.trim()).length
}

describe('Varias personas a la vez (T054)', () => {
  it(`2 escritores × ${N} eventos simultáneos, con otra PC leyendo mientras tanto: sin pérdidas ni duplicados`, async () => {
    const logA = new EventLog(dir, ana)
    const logL = new EventLog(dir, luis)

    // Otra PC lee una y otra vez mientras se escribe (como hace el vigilante al detectar cambios).
    let writing = true
    const seenCounts: number[] = []
    const reader = (async () => {
      while (writing) {
        const { events } = await readAllEvents(dir)
        expect(new Set(events.map((e) => e.id)).size).toBe(events.length)
        seenCounts.push(events.length)
        await new Promise((r) => setTimeout(r, 5))
      }
    })()

    // Todas las escrituras se lanzan a la vez, intercaladas entre las dos personas.
    const writes: Promise<void>[] = []
    for (let i = 0; i < N; i++) {
      writes.push(logA.append(note(ana, i)))
      writes.push(logL.append(note(luis, i)))
    }
    await Promise.all(writes)
    writing = false
    await reader

    const { events, skipped } = await readAllEvents(dir)
    expect(skipped).toBe(0)
    expect(events).toHaveLength(2 * N)
    expect(new Set(events.map((e) => e.id)).size).toBe(2 * N)
    for (const who of [ana, luis]) {
      const mine = events.filter((e) => e.by === who.username).map((e) => e.id)
      const expected = Array.from({ length: N }, (_, i) => note(who, i).id)
      expect(new Set(mine)).toEqual(new Set(expected))
    }

    // Un archivo, un escritor: cada persona tiene solo su carpeta y su archivo del mes, con sus N líneas.
    expect((await readdir(dir)).sort()).toEqual(['ana@pc-a', 'luis@pc-b'])
    expect(await lineCount(join(dir, 'ana@pc-a', '2026-12.jsonl'))).toBe(N)
    expect(await lineCount(join(dir, 'luis@pc-b', '2026-12.jsonl'))).toBe(N)

    // Lo que vio la otra PC mientras tanto solo crece: nunca "desaparece" algo ya leído.
    for (let i = 1; i < seenCounts.length; i++)
      expect(seenCounts[i]).toBeGreaterThanOrEqual(seenCounts[i - 1])
  }, 60_000)

  it('la misma persona en dos PCs escribe en dos carpetas distintas', async () => {
    const anaLaptop: Identity = { username: 'ana', machine: 'laptop-7' }
    await Promise.all([
      new EventLog(dir, ana).append(note(ana, 1)),
      new EventLog(dir, anaLaptop).append(note(anaLaptop, 2))
    ])
    expect((await readdir(dir)).sort()).toEqual(['ana@laptop-7', 'ana@pc-a'])
    expect((await readAllEvents(dir)).events).toHaveLength(2)
  })

  it('una copia en conflicto de OneDrive se lee sin duplicar y no se pierde ningún evento (T051)', async () => {
    const log = new EventLog(dir, ana)
    for (let i = 0; i < 3; i++) await log.append(note(ana, i))
    const original = join(dir, 'ana@pc-a', '2026-12.jsonl')
    const copy = join(dir, 'ana@pc-a', '2026-12-PC-A.jsonl')
    // OneDrive dejó una copia con un evento que el original no tiene.
    await copyFile(original, copy)
    await appendFile(copy, JSON.stringify(note(ana, 99)) + '\n')

    const { events, skipped } = await readAllEvents(dir)
    expect(skipped).toBe(0)
    expect(events.map((e) => e.id).sort()).toEqual([0, 1, 2, 99].map((i) => uuid(ana, i)))
  })
})
