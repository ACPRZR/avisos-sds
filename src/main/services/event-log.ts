import { appendFile, mkdir, open, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { AppError } from '@shared/errors'
import { monthOf } from '@shared/domain/ids'
import { AppEventSchema } from '@shared/domain/schemas'
import { compareEvents } from '@shared/domain/event-order'
import type { AppEvent, Identity } from '@shared/domain/types'
import { errorCode, isTmp, withRetry } from './shared-store'

/**
 * Registro de eventos (T016, plan §4.2, §6.2).
 * Cada usuario + PC escribe SOLO en `events/<usuario>@<pc>/<AAAA-MM>.jsonl` y solo agrega líneas.
 */

const EVENT_FILE_RE = /^\d{4}-\d{2}\.jsonl$/
/**
 * Copia en conflicto de un archivo de eventos (p. ej. `2026-12-PC-SDS-01.jsonl`, T051). También se lee:
 * los eventos solo se agregan y tienen `id` único, así que juntar las dos copias no duplica nada y
 * no se pierde ningún aviso. Configuración → Diagnóstico la sigue mostrando para que se borre.
 */
const EVENT_CONFLICT_RE = /^\d{4}-\d{2}.+\.jsonl$/

export function writerFolderName(id: Identity): string {
  return `${id.username}@${id.machine}`
}

/** ¿El archivo termina en salto de línea? Si una escritura anterior quedó a medias, la siguiente empieza en línea nueva. */
async function endsWithNewline(file: string): Promise<boolean> {
  let fh
  try {
    fh = await withRetry(() => open(file, 'r'))
  } catch (e) {
    if (errorCode(e) === 'ENOENT') return true
    throw e
  }
  try {
    const { size } = await fh.stat()
    if (size === 0) return true
    const buf = Buffer.alloc(1)
    await fh.read(buf, 0, 1, size - 1)
    return buf[0] === 0x0a
  } finally {
    await fh.close()
  }
}

export type ReadAllResult = { events: AppEvent[]; skipped: number }

/**
 * Lee los eventos de todas las personas. Tolerante: salta líneas dañadas o incompletas,
 * eventos de tipo desconocido y eventos cuyo autor no coincide con su carpeta; quita `id` repetidos.
 */
export async function readAllEvents(eventsDir: string): Promise<ReadAllResult> {
  let writers
  try {
    writers = await withRetry(() => readdir(eventsDir, { withFileTypes: true }))
  } catch (e) {
    if (errorCode(e) === 'ENOENT') return { events: [], skipped: 0 }
    throw e
  }

  const seen = new Set<string>()
  const events: AppEvent[] = []
  let skipped = 0

  for (const w of writers) {
    if (!w.isDirectory()) continue
    const files = (await withRetry(() => readdir(join(eventsDir, w.name))))
      .filter((f) => !isTmp(f) && (EVENT_FILE_RE.test(f) || EVENT_CONFLICT_RE.test(f)))
      .sort()
    for (const f of files) {
      // Si el archivo sigue bloqueado tras los reintentos, el error sube y la app se queda con el último estado bueno.
      const text = await withRetry(() => readFile(join(eventsDir, w.name, f), 'utf8'))
      for (const raw of text.split('\n')) {
        const line = raw.trim()
        if (!line) continue
        let data: unknown
        try {
          data = JSON.parse(line)
        } catch {
          skipped++
          continue
        }
        const parsed = AppEventSchema.safeParse(data)
        if (
          !parsed.success ||
          writerFolderName({ username: parsed.data.by, machine: parsed.data.machine }) !== w.name
        ) {
          skipped++
          continue
        }
        if (seen.has(parsed.data.id)) continue
        seen.add(parsed.data.id)
        events.push(parsed.data)
      }
    }
  }

  events.sort(compareEvents)
  return { events, skipped }
}

export class EventLog {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly eventsDir: string,
    private readonly writer: Identity
  ) {}

  /** Carpeta propia de este usuario + PC. */
  get folder(): string {
    return join(this.eventsDir, writerFolderName(this.writer))
  }

  /** Agrega un evento. Las llamadas se encolan para que dos escrituras no se mezclen en el archivo. */
  append(event: AppEvent): Promise<void> {
    const run = (): Promise<void> => this.write(event)
    const result = this.queue.then(run, run)
    this.queue = result.catch(() => undefined)
    return result
  }

  readAll(): Promise<ReadAllResult> {
    return readAllEvents(this.eventsDir)
  }

  private async write(event: AppEvent): Promise<void> {
    const parsed = AppEventSchema.safeParse(event)
    if (!parsed.success)
      throw new AppError('invalid_input', 'El evento no tiene el formato esperado.')
    const e = parsed.data
    if (e.by !== this.writer.username || e.machine !== this.writer.machine) {
      throw new AppError('forbidden', 'Solo se puede escribir en la carpeta de eventos propia.')
    }
    await mkdir(this.folder, { recursive: true })
    const file = join(this.folder, `${monthOf(e.at)}.jsonl`)
    const prefix = (await endsWithNewline(file)) ? '' : '\n'
    // Si OneDrive tiene el archivo bloqueado mientras lo sube, se reintenta (T053). Un `appendFile`
    // que falla al abrir no escribió nada, así que reintentarlo no duplica la línea.
    await withRetry(() => appendFile(file, prefix + JSON.stringify(e) + '\n', 'utf8'))
  }
}
