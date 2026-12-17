import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  RETRY_DELAYS_MS,
  findConflictCopies,
  fsRetries,
  isTransientFsError,
  latestMtime,
  listReports,
  readJson,
  reportPaths,
  spacePaths,
  withRetry,
  writeJsonAtomic
} from '../../src/main/services/shared-store'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ind-store-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const Doc = z.object({ v: z.literal(1), name: z.string() })

describe('writeJsonAtomic', () => {
  it('escribe, sobrescribe y no deja archivos .tmp', async () => {
    const file = join(dir, 'sub', 'doc.json')
    await writeJsonAtomic(file, { v: 1, name: 'a' })
    await writeJsonAtomic(file, { v: 1, name: 'b' })
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ v: 1, name: 'b' })
    expect((await readdir(join(dir, 'sub'))).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })

  it('20 escrituras simultáneas dejan un JSON válido y ningún .tmp', async () => {
    const file = join(dir, 'doc.json')
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        writeJsonAtomic(file, { v: 1, name: `n${i}` }).catch(() => undefined)
      )
    )
    expect(Doc.parse(JSON.parse(await readFile(file, 'utf8'))).name).toMatch(/^n\d+$/)
    expect((await readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })
})

describe('readJson', () => {
  it('lee y valida (acepta BOM)', async () => {
    const file = join(dir, 'doc.json')
    const BOM = String.fromCharCode(0xfeff)
    await writeFile(file, BOM + '{"v":1,"name":"ok"}')
    expect(await readJson(file, Doc)).toEqual({ v: 1, name: 'ok' })
  })

  it('distingue archivo faltante, JSON dañado y esquema inválido', async () => {
    await expect(readJson(join(dir, 'no.json'), Doc)).rejects.toMatchObject({ code: 'not_found' })
    await writeFile(join(dir, 'roto.json'), '{"v":1,')
    await expect(readJson(join(dir, 'roto.json'), Doc)).rejects.toMatchObject({
      code: 'invalid_json'
    })
    await writeFile(join(dir, 'malo.json'), '{"v":2,"name":"x"}')
    await expect(readJson(join(dir, 'malo.json'), Doc)).rejects.toMatchObject({
      code: 'invalid_schema'
    })
  })

  it('el mensaje de error no incluye la ruta completa', async () => {
    await expect(readJson(join(dir, 'no.json'), Doc)).rejects.toThrow(/^No se encontró no\.json\.$/)
  })
})

describe('listReports', () => {
  it('lee los meta válidos y cuenta los inválidos o incompletos', async () => {
    const paths = spacePaths(dir)
    const meta = (id: string): object => ({
      v: 1,
      id,
      loadedAt: '2026-12-10T15:30:00.000Z',
      loadedBy: 'ana',
      sourceFileName: 'Reporte.xlsx',
      countsByIndicator: { no_escriben: 3 },
      fcpCount: 2,
      skippedRows: 0
    })
    await writeJsonAtomic(
      reportPaths(paths, '2026-12-10T15-30-00Z_aaaaaa').meta,
      meta('2026-12-10T15-30-00Z_aaaaaa')
    )
    await writeJsonAtomic(
      reportPaths(paths, '2026-12-11T15-30-00Z_bbbbbb').meta,
      meta('2026-12-11T15-30-00Z_bbbbbb')
    )
    await mkdir(join(paths.reports, 'a-medio-sincronizar'), { recursive: true })
    await writeJsonAtomic(reportPaths(paths, 'malo').meta, { v: 1 })

    const { reports, invalid } = await listReports(paths)
    expect(reports.map((r) => r.id).sort()).toEqual([
      '2026-12-10T15-30-00Z_aaaaaa',
      '2026-12-11T15-30-00Z_bbbbbb'
    ])
    expect(invalid).toBe(2)
  })

  it('sin carpeta reports devuelve vacío', async () => {
    expect(await listReports(spacePaths(join(dir, 'no-existe')))).toEqual({
      reports: [],
      invalid: 0,
      misplaced: []
    })
  })

  it('una carpeta de reporte duplicada por OneDrive no cuenta dos veces y se informa (T051)', async () => {
    const paths = spacePaths(dir)
    const id = '2026-12-11T15-30-00Z_bbbbbb'
    const meta = {
      v: 1,
      id,
      loadedAt: '2026-12-11T15:30:00.000Z',
      loadedBy: 'ana',
      sourceFileName: 'Reporte.xlsx',
      countsByIndicator: { no_escriben: 3 },
      fcpCount: 2,
      skippedRows: 0
    }
    await writeJsonAtomic(reportPaths(paths, id).meta, meta)
    await writeJsonAtomic(reportPaths(paths, `${id}-PC-SDS-01`).meta, meta)
    const { reports, misplaced } = await listReports(paths)
    expect(reports.map((r) => r.id)).toEqual([id])
    expect(misplaced).toEqual([`reports/${id}-PC-SDS-01/`])
  })
})

describe('withRetry (T053: archivo bloqueado o solo en la nube)', () => {
  const fsError = (code: string): Error => Object.assign(new Error(code), { code })

  it('reintenta un error pasajero y devuelve el resultado', async () => {
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(fsError('EBUSY'))
      .mockRejectedValueOnce(fsError('EPERM'))
      .mockResolvedValue('ok')
    const before = fsRetries.count
    await expect(withRetry(fn, [1, 1])).resolves.toBe('ok')
    expect(fn).toHaveBeenCalledTimes(3)
    expect(fsRetries.count - before).toBe(2)
  })

  it('espera cada vez más: 150 ms y luego 450 ms (3 intentos en total)', async () => {
    vi.useFakeTimers()
    try {
      const fn = vi.fn<() => Promise<string>>().mockRejectedValue(fsError('EBUSY'))
      const done = withRetry(fn).catch((e: unknown) => e)
      await vi.advanceTimersByTimeAsync(0)
      expect(fn).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(149)
      expect(fn).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(fn).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(449)
      expect(fn).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(1)
      expect(fn).toHaveBeenCalledTimes(3)
      expect(await done).toMatchObject({ code: 'EBUSY' })
      expect(RETRY_DELAYS_MS).toEqual([150, 450])
    } finally {
      vi.useRealTimers()
    }
  })

  it('no reintenta lo que no es pasajero (archivo inexistente, error de formato)', async () => {
    const missing = vi.fn<() => Promise<string>>().mockRejectedValue(fsError('ENOENT'))
    await expect(withRetry(missing, [1, 1])).rejects.toMatchObject({ code: 'ENOENT' })
    expect(missing).toHaveBeenCalledTimes(1)
    const broken = vi.fn<() => Promise<string>>().mockRejectedValue(new SyntaxError('JSON'))
    await expect(withRetry(broken, [1, 1])).rejects.toThrow(SyntaxError)
    expect(broken).toHaveBeenCalledTimes(1)
  })

  it('reconoce los errores pasajeros de Windows y OneDrive', () => {
    for (const code of ['EBUSY', 'EPERM', 'EACCES', 'EAGAIN', 'EIO', 'ETIMEDOUT', 'UNKNOWN'])
      expect(isTransientFsError(fsError(code))).toBe(true)
    expect(isTransientFsError(fsError('ENOENT'))).toBe(false)
    expect(isTransientFsError(new Error('sin código'))).toBe(false)
  })
})

describe('findConflictCopies', () => {
  it('detecta copias de OneDrive y archivos inesperados, e ignora .tmp', async () => {
    const paths = spacePaths(dir)
    const touch = async (rel: string): Promise<void> => {
      await mkdir(join(dir, rel, '..'), { recursive: true })
      await writeFile(join(dir, rel), '{}')
    }
    await touch('manifest.json')
    await touch('manifest-PC-SDS-01.json')
    await touch('config/settings.json')
    await touch('config/settings-PC-SDS-01.json')
    await touch('config/users.json.abc123.tmp')
    await touch('reports/r1/meta.json')
    await touch('reports/r1/snapshot-LAPTOP-07.json')
    await touch('events/ana@pc-a/2026-12.jsonl')
    await touch('events/ana@pc-a/2026-12-PC-SDS-01.jsonl')

    expect(await findConflictCopies(paths)).toEqual([
      'config/settings-PC-SDS-01.json',
      'events/ana@pc-a/2026-12-PC-SDS-01.jsonl',
      'manifest-PC-SDS-01.json',
      'reports/r1/snapshot-LAPTOP-07.json'
    ])
  })
})

describe('latestMtime', () => {
  it('null si no hay archivos; fecha ISO si los hay', async () => {
    const paths = spacePaths(join(dir, 'space'))
    expect(await latestMtime(paths)).toBeNull()
    await writeJsonAtomic(paths.settings, { v: 1 })
    expect(await latestMtime(paths)).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })
})
