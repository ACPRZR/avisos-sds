import { appendFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newId } from '@shared/domain/ids'
import type { AppEvent, Identity } from '@shared/domain/types'
import { EventLog, readAllEvents } from '../../src/main/services/event-log'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ind-events-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const ana: Identity = { username: 'ana', machine: 'pc-a' }
const luis: Identity = { username: 'luis', machine: 'pc-b' }

function note(writer: Identity, at = '2026-12-14T10:00:00.000Z', id = newId()): AppEvent {
  return {
    v: 1,
    id,
    at,
    by: writer.username,
    machine: writer.machine,
    type: 'note_added',
    fcpCode: 'PE0749',
    text: 'nota'
  }
}

describe('EventLog.append', () => {
  it('crea la carpeta propia y un archivo por mes', async () => {
    const log = new EventLog(dir, ana)
    await log.append(note(ana, '2026-12-31T23:00:00.000Z'))
    await log.append(note(ana, '2027-01-01T01:00:00.000Z'))
    expect(await readdir(join(dir, 'ana@pc-a'))).toEqual(['2026-12.jsonl', '2027-01.jsonl'])
  })

  it('no permite escribir eventos de otra persona (un archivo, un escritor)', async () => {
    const log = new EventLog(dir, ana)
    await expect(log.append(note(luis))).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('rechaza un evento inválido', async () => {
    const log = new EventLog(dir, ana)
    await expect(log.append({ ...note(ana), id: 'no-uuid' } as AppEvent)).rejects.toMatchObject({
      code: 'invalid_input'
    })
  })
})

describe('concurrencia', () => {
  it('dos escritores agregando a la vez: no se pierde ni se duplica nada', async () => {
    const a = new EventLog(dir, ana)
    const b = new EventLog(dir, luis)
    await Promise.all([
      ...Array.from({ length: 200 }, () => a.append(note(ana))),
      ...Array.from({ length: 200 }, () => b.append(note(luis)))
    ])
    const { events, skipped } = await readAllEvents(dir)
    expect(events).toHaveLength(400)
    expect(new Set(events.map((e) => e.id)).size).toBe(400)
    expect(skipped).toBe(0)
    expect((await readdir(dir)).sort()).toEqual(['ana@pc-a', 'luis@pc-b'])
  })

  it('el mismo escritor con 100 llamadas simultáneas deja 100 líneas completas', async () => {
    const a = new EventLog(dir, ana)
    await Promise.all(Array.from({ length: 100 }, () => a.append(note(ana))))
    const lines = (await readFile(join(dir, 'ana@pc-a', '2026-12.jsonl'), 'utf8'))
      .trim()
      .split('\n')
    expect(lines).toHaveLength(100)
    expect(lines.every((l) => JSON.parse(l).type === 'note_added')).toBe(true)
  })
})

describe('readAllEvents', () => {
  it('salta líneas dañadas y cuenta cuántas', async () => {
    const folder = join(dir, 'ana@pc-a')
    await mkdir(folder, { recursive: true })
    const good = JSON.stringify(note(ana))
    await writeFile(join(folder, '2026-12.jsonl'), `${good}\nbasura\n{"incompleto":\n\n`)
    const { events, skipped } = await readAllEvents(dir)
    expect(events).toHaveLength(1)
    expect(skipped).toBe(2)
  })

  it('después de una línea a medias, el siguiente evento empieza en línea nueva', async () => {
    const folder = join(dir, 'ana@pc-a')
    await mkdir(folder, { recursive: true })
    await appendFile(join(folder, '2026-12.jsonl'), '{"v":1,"id":"cortado')
    await new EventLog(dir, ana).append(note(ana))
    const { events, skipped } = await readAllEvents(dir)
    expect(events).toHaveLength(1)
    expect(skipped).toBe(1)
  })

  it('quita ids repetidos', async () => {
    const e = note(ana)
    const folder = join(dir, 'ana@pc-a')
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, '2026-12.jsonl'), `${JSON.stringify(e)}\n${JSON.stringify(e)}\n`)
    expect((await readAllEvents(dir)).events).toHaveLength(1)
  })

  it('ignora eventos cuyo autor no coincide con la carpeta', async () => {
    const folder = join(dir, 'ana@pc-a')
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, '2026-12.jsonl'), JSON.stringify(note(luis)) + '\n')
    const { events, skipped } = await readAllEvents(dir)
    expect(events).toHaveLength(0)
    expect(skipped).toBe(1)
  })

  it('ignora .tmp y otros archivos, pero lee la copia en conflicto de OneDrive sin duplicar (T051)', async () => {
    const folder = join(dir, 'ana@pc-a')
    await mkdir(folder, { recursive: true })
    const kept = note(ana)
    const line = JSON.stringify(kept) + '\n'
    await writeFile(join(folder, '2026-12.jsonl.tmp'), JSON.stringify(note(ana)) + '\n')
    await writeFile(join(folder, 'notas.txt'), JSON.stringify(note(ana)) + '\n')
    await writeFile(join(folder, '2026-12.jsonl'), line)
    await writeFile(join(folder, '2026-12-PC-SDS-01.jsonl'), line)
    expect((await readAllEvents(dir)).events.map((e) => e.id)).toEqual([kept.id])
  })

  it('devuelve los eventos ordenados por fecha', async () => {
    const log = new EventLog(dir, ana)
    await log.append(note(ana, '2026-12-14T12:00:00.000Z'))
    await log.append(note(ana, '2026-12-14T08:00:00.000Z'))
    const { events } = await readAllEvents(dir)
    expect(events.map((e) => e.at)).toEqual([
      '2026-12-14T08:00:00.000Z',
      '2026-12-14T12:00:00.000Z'
    ])
  })

  it('sin carpeta de eventos devuelve vacío', async () => {
    expect(await readAllEvents(join(dir, 'no-existe'))).toEqual({ events: [], skipped: 0 })
  })
})
