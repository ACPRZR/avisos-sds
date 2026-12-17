import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { z } from 'zod'
import { AppError } from '@shared/errors'
import { ReportMetaSchema } from '@shared/domain/schemas'
import type { ReportMeta } from '@shared/domain/types'

/**
 * Acceso a la carpeta compartida (T015, plan §4).
 * Regla: un archivo, un escritor. Toda escritura es atómica: se escribe un `.tmp` y se renombra.
 */

export const DATA_DIR_NAME = 'Indicadores-datos'
const CONFIG_FILES = new Set(['settings.json', 'users.json', 'templates.json'])
const REPORT_FILES = new Set(['meta.json', 'snapshot.json'])
const EVENT_FILE_RE = /^\d{4}-\d{2}\.jsonl$/

export type SpacePaths = {
  root: string
  manifest: string
  config: string
  settings: string
  users: string
  templates: string
  reports: string
  events: string
  installer: string
}

export function dataRootOf(folder: string): string {
  return join(folder, DATA_DIR_NAME)
}

export function spacePaths(root: string): SpacePaths {
  const config = join(root, 'config')
  return {
    root,
    manifest: join(root, 'manifest.json'),
    config,
    settings: join(config, 'settings.json'),
    users: join(config, 'users.json'),
    templates: join(config, 'templates.json'),
    reports: join(root, 'reports'),
    events: join(root, 'events'),
    installer: join(root, 'instalador')
  }
}

export function reportPaths(
  paths: SpacePaths,
  reportId: string
): { meta: string; snapshot: string } {
  const dir = join(paths.reports, reportId)
  return { meta: join(dir, 'meta.json'), snapshot: join(dir, 'snapshot.json') }
}

export function isTmp(name: string): boolean {
  return name.endsWith('.tmp')
}

export function errorCode(e: unknown): string | undefined {
  return typeof e === 'object' && e !== null && 'code' in e
    ? String((e as { code: unknown }).code)
    : undefined
}

/**
 * Errores que suelen ser pasajeros en una carpeta sincronizada (T053): OneDrive bloquea el archivo
 * mientras lo sube (`EBUSY`/`EPERM`), o el archivo está "solo en la nube" y se está descargando
 * (Windows lo informa como `EIO`, `ETIMEDOUT` o un código desconocido).
 * `ENOENT` no está: si el archivo no existe, reintentar no sirve.
 */
const TRANSIENT_CODES = new Set([
  'EBUSY',
  'EPERM',
  'EACCES',
  'EAGAIN',
  'EIO',
  'ETIMEDOUT',
  'UNKNOWN'
])

export function isTransientFsError(e: unknown): boolean {
  const code = errorCode(e)
  return code !== undefined && TRANSIENT_CODES.has(code)
}

/** 3 intentos con espera creciente: el primero enseguida, luego a los 150 ms y a los 450 ms. */
export const RETRY_DELAYS_MS: readonly number[] = [150, 450]

/** Reintentos hechos desde que arrancó la app (solo un número, para los registros técnicos). */
export const fsRetries = { count: 0 }

/** Ejecuta `fn` y la repite si falla con un error pasajero. Cualquier otro error sale enseguida. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  delays: readonly number[] = RETRY_DELAYS_MS
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (e) {
      if (attempt >= delays.length || !isTransientFsError(e)) throw e
      fsRetries.count++
      await new Promise((r) => setTimeout(r, delays[attempt]))
    }
  }
}

export async function pathExists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

/** Lee y valida un JSON. Errores: `not_found`, `invalid_json`, `invalid_schema` (sin rutas en el mensaje). */
export async function readJson<S extends z.ZodType>(file: string, schema: S): Promise<z.output<S>> {
  let text: string
  try {
    text = await withRetry(() => readFile(file, 'utf8'))
  } catch (e) {
    if (errorCode(e) === 'ENOENT')
      throw new AppError('not_found', `No se encontró ${basename(file)}.`)
    throw e
  }
  let data: unknown
  try {
    // Algunos editores de Windows guardan el JSON con BOM (U+FEFF) al inicio: se quita.
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  } catch {
    throw new AppError('invalid_json', `${basename(file)} está dañado (no es JSON válido).`)
  }
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    throw new AppError('invalid_schema', `${basename(file)} no tiene el formato esperado.`)
  }
  return parsed.data
}

/**
 * Escritura atómica: `<archivo>.<azar>.tmp` en la misma carpeta y luego renombrar.
 * `compact` sin sangría, para archivos grandes como el snapshot.
 * El renombrado se reintenta: si OneDrive está subiendo el archivo de destino, Windows lo bloquea un momento.
 */
export async function writeJsonAtomic(
  file: string,
  data: unknown,
  opts: { compact?: boolean } = {}
): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${Math.random().toString(36).slice(2, 8)}.tmp`
  const json = opts.compact ? JSON.stringify(data) : JSON.stringify(data, null, 2)
  await withRetry(() => writeFile(tmp, json + '\n', 'utf8'))
  try {
    await withRetry(() => rename(tmp, file))
  } catch (e) {
    await unlink(tmp).catch(() => undefined)
    throw e
  }
}

async function listDir(dir: string): Promise<{ name: string; isDir: boolean }[]> {
  try {
    const entries = await withRetry(() => readdir(dir, { withFileTypes: true }))
    return entries.map((e) => ({ name: e.name, isDir: e.isDirectory() }))
  } catch (e) {
    if (errorCode(e) === 'ENOENT') return []
    throw e
  }
}

/**
 * Metadatos de todos los reportes. Un reporte sin `meta.json` válido (p. ej. a medio sincronizar) se salta.
 * Una carpeta cuyo nombre no coincide con el `id` de su `meta.json` es una copia (p. ej. OneDrive la
 * duplicó con el nombre de la PC): se salta para no contar el reporte dos veces y se devuelve en `misplaced`.
 */
export async function listReports(
  paths: SpacePaths
): Promise<{ reports: ReportMeta[]; invalid: number; misplaced: string[] }> {
  const reports: ReportMeta[] = []
  const misplaced: string[] = []
  let invalid = 0
  for (const entry of await listDir(paths.reports)) {
    if (!entry.isDir) continue
    let meta: ReportMeta
    try {
      meta = await readJson(reportPaths(paths, entry.name).meta, ReportMetaSchema)
    } catch {
      invalid++
      continue
    }
    if (meta.id === entry.name) reports.push(meta)
    else misplaced.push(`reports/${entry.name}/`)
  }
  return { reports, invalid, misplaced }
}

/**
 * Archivos que no deberían estar: copias en conflicto de OneDrive (p. ej. `settings-PC-SDS-01.json`)
 * u otros inesperados. Devuelve rutas relativas al espacio, con `/`.
 */
export async function findConflictCopies(paths: SpacePaths): Promise<string[]> {
  const found: string[] = []

  for (const e of await listDir(paths.root)) {
    if (!e.isDir && !isTmp(e.name) && e.name !== 'manifest.json' && e.name.startsWith('manifest')) {
      found.push(e.name)
    }
  }
  for (const e of await listDir(paths.config)) {
    if (!e.isDir && !isTmp(e.name) && !CONFIG_FILES.has(e.name)) found.push(`config/${e.name}`)
  }
  for (const r of await listDir(paths.reports)) {
    if (!r.isDir) continue
    for (const e of await listDir(join(paths.reports, r.name))) {
      if (!e.isDir && !isTmp(e.name) && !REPORT_FILES.has(e.name))
        found.push(`reports/${r.name}/${e.name}`)
    }
  }
  for (const w of await listDir(paths.events)) {
    if (!w.isDir) continue
    for (const e of await listDir(join(paths.events, w.name))) {
      if (!e.isDir && !isTmp(e.name) && !EVENT_FILE_RE.test(e.name))
        found.push(`events/${w.name}/${e.name}`)
    }
  }
  return found.sort()
}

/** Fecha de modificación más reciente en el espacio (para "Datos actualizados hace X min"). */
export async function latestMtime(paths: SpacePaths): Promise<string | null> {
  let latest = 0
  async function walk(dir: string, depth: number): Promise<void> {
    for (const e of await listDir(dir)) {
      if (isTmp(e.name)) continue
      const full = join(dir, e.name)
      if (e.isDir) {
        if (full !== paths.installer && depth < 3) await walk(full, depth + 1)
        continue
      }
      try {
        latest = Math.max(latest, (await stat(full)).mtimeMs)
      } catch {
        /* el archivo desapareció mientras se recorría */
      }
    }
  }
  await walk(paths.root, 0)
  return latest > 0 ? new Date(latest).toISOString() : null
}
