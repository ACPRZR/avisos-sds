import { appendFile, mkdir, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Registro técnico (T073, FR-091): una línea JSON por evento en `userData/logs/indicadores-AAAA-MM.log`.
 * Nunca guarda nombres, teléfonos ni ID: solo un código y valores "seguros" (números y palabras
 * cortas sin espacios). Todo texto con 7 o más dígitos seguidos (teléfono, ID de participante) o con
 * espacios (un nombre) se reemplaza por "[omitido]". Conserva los últimos 6 meses. Nunca falla.
 */

const KEEP_FILES = 6
const SAFE_TEXT = /^[\w.:-]{0,40}$/

export type LogDetail = Record<string, number | string>

/** Deja pasar solo valores que no pueden ser datos personales. */
export function sanitize(detail: LogDetail = {}): LogDetail {
  const out: LogDetail = {}
  for (const [key, value] of Object.entries(detail)) {
    if (!/^[a-zA-Z_]{1,30}$/.test(key)) continue
    if (typeof value === 'number') out[key] = Number.isFinite(value) ? value : 0
    else out[key] = SAFE_TEXT.test(value) && !/\d{7,}/.test(value) ? value : '[omitido]'
  }
  return out
}

export function createLogger(
  dir: string,
  opts: { now?: () => Date; echo?: boolean } = {}
): (code: string, detail?: LogDetail) => void {
  const now = opts.now ?? ((): Date => new Date())
  let chain: Promise<unknown> = mkdir(dir, { recursive: true })
    .then(async () => {
      // Limpieza al iniciar: solo los últimos KEEP_FILES meses.
      const files = (await readdir(dir))
        .filter((f) => /^indicadores-\d{4}-\d{2}\.log$/.test(f))
        .sort()
      await Promise.all(files.slice(0, -KEEP_FILES).map((f) => rm(join(dir, f), { force: true })))
    })
    .catch(() => undefined)

  return (code, detail) => {
    const at = now()
    const safeCode = /^[a-z0-9_]{1,40}$/.test(code) ? code : 'invalid_code'
    const line = JSON.stringify({ at: at.toISOString(), code: safeCode, ...sanitize(detail) })
    if (opts.echo) console.warn(`[indicadores] ${line}`)
    const file = join(dir, `indicadores-${at.toISOString().slice(0, 7)}.log`)
    // En cola: las líneas quedan en orden y un error de disco nunca rompe la app.
    chain = chain.then(() => appendFile(file, line + '\n', 'utf8')).catch(() => undefined)
  }
}
