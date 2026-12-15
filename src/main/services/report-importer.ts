import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { AppError } from '@shared/errors'
import { dayToIso, isoToDay, todayDay, type EpochDay } from '@shared/domain/dates'
import { newId, newReportId } from '@shared/domain/ids'
import { runImport, type ImportComputation } from '@shared/domain/import'
import type { RawReport } from '@shared/domain/indicators/types'
import { SnapshotSchema } from '@shared/domain/schemas'
import type { IndicatorId, ReportMeta, Settings, Snapshot } from '@shared/domain/types'
import type { ImportPreview } from '@shared/ipc-contract'
import { ExcelReportSource, type ReportSource } from './report-source'
import { reportPaths, spacePaths, writeJsonAtomic } from './shared-store'

/**
 * Importador de reportes (T031). Flujo: elegir archivo → vista previa en memoria (con `previewId`)
 * → cambiar la fecha de corte si hace falta → publicar. Publicar escribe snapshot.json y, AL FINAL,
 * meta.json: un reporte a medio escribir nunca aparece como publicado.
 */

const MAX_FILE_BYTES = 60 * 1024 * 1024
const MAX_PREVIEWS = 2

type ImportSettings = Pick<Settings, 'zones' | 'enabledIndicators'>

type Stored = {
  raw: RawReport
  fileName: string
  cutoffDay: EpochDay
  computation: ImportComputation
}

function parseCutoff(cutoffDate: string | undefined): EpochDay {
  if (!cutoffDate) return todayDay()
  const day = isoToDay(cutoffDate)
  if (day === null) throw new AppError('invalid_input', 'La fecha de corte no es válida.')
  return day
}

function countBy(
  pendings: Snapshot['pendings'],
  keep: (p: Snapshot['pendings'][number]) => boolean
): Partial<Record<IndicatorId, number>> {
  const counts: Partial<Record<IndicatorId, number>> = {}
  for (const p of pendings) if (keep(p)) counts[p.indicatorId] = (counts[p.indicatorId] ?? 0) + 1
  return counts
}

export class ReportImporter {
  private readonly previews = new Map<string, Stored>()

  constructor(private readonly source: ReportSource = new ExcelReportSource()) {}

  async previewFile(
    path: string,
    settings: ImportSettings,
    cutoffDate?: string
  ): Promise<ImportPreview> {
    if (extname(path).toLowerCase() !== '.xlsx') {
      throw new AppError('invalid_input', 'Elige un archivo de Excel (.xlsx).')
    }
    let size: number
    try {
      size = (await stat(path)).size
    } catch {
      throw new AppError('not_found', 'No se encontró el archivo.')
    }
    if (size > MAX_FILE_BYTES)
      throw new AppError('invalid_input', 'El archivo es demasiado grande.')

    const unreadable = new AppError(
      'invalid_input',
      'No se pudo leer el archivo. ¿Es un Excel válido y está cerrado?'
    )
    let data: Uint8Array
    try {
      data = await readFile(path)
    } catch {
      throw unreadable
    }
    // Un .xlsx es un ZIP: empieza con "PK". Sin esto, SheetJS leería un texto cualquiera como CSV.
    if (data.length < 4 || data[0] !== 0x50 || data[1] !== 0x4b) throw unreadable

    let raw: RawReport
    try {
      raw = await this.source.load(data)
    } catch {
      throw unreadable
    }

    return this.previewRaw(raw, basename(path), settings, cutoffDate)
  }

  /**
   * Vista previa de un `RawReport` ya armado: lo usa el Excel (arriba) y la base (US11).
   * `label` queda como "archivo de origen" del reporte publicado.
   */
  previewRaw(
    raw: RawReport,
    label: string,
    settings: ImportSettings,
    cutoffDate?: string
  ): ImportPreview {
    const cutoffDay = parseCutoff(cutoffDate)
    const previewId = newId()
    this.keep(previewId, {
      raw,
      fileName: label,
      cutoffDay,
      computation: runImport(raw, { cutoffDay, settings })
    })
    return this.toPreview(previewId)
  }

  recompute(previewId: string, cutoffDate: string, settings: ImportSettings): ImportPreview {
    const stored = this.get(previewId)
    stored.cutoffDay = parseCutoff(cutoffDate)
    stored.computation = runImport(stored.raw, { cutoffDay: stored.cutoffDay, settings })
    return this.toPreview(previewId)
  }

  async publish(
    previewId: string,
    target: { root: string; by: string },
    now: Date = new Date()
  ): Promise<ReportMeta> {
    const stored = this.get(previewId)
    const { computation } = stored
    if (!computation.canPublish) {
      throw new AppError('invalid_input', 'El reporte tiene errores: corrígelos antes de publicar.')
    }

    const id = newReportId(now)
    const snapshot: Snapshot = {
      v: 1,
      reportId: id,
      fcps: computation.fcps,
      pendings: computation.pendings
    }
    // Red de seguridad: nada que no cumpla el esquema llega a la carpeta compartida.
    if (!SnapshotSchema.safeParse(snapshot).success) {
      throw new AppError(
        'unexpected',
        'El reporte generado no tiene el formato esperado. No se publicó.'
      )
    }

    const meta: ReportMeta = {
      v: 1,
      id,
      loadedAt: now.toISOString(),
      loadedBy: target.by,
      sourceFileName: stored.fileName,
      countsByIndicator: countBy(computation.pendings, () => true),
      outOfZoneByIndicator: countBy(computation.pendings, (p) => p.outOfZone),
      fcpCount: computation.fcps.length,
      skippedRows: computation.skippedByReason.reduce((n, g) => n + g.count, 0),
      cutoffDate: dayToIso(stored.cutoffDay),
      source: stored.raw.source
    }

    const paths = reportPaths(spacePaths(target.root), id)
    await writeJsonAtomic(paths.snapshot, snapshot, { compact: true })
    await writeJsonAtomic(paths.meta, meta)
    this.previews.delete(previewId)
    return meta
  }

  discard(previewId: string): void {
    this.previews.delete(previewId)
  }

  private get(previewId: string): Stored {
    const stored = this.previews.get(previewId)
    if (!stored)
      throw new AppError(
        'not_found',
        'La vista previa ya no está disponible. Vuelve a elegir el archivo.'
      )
    return stored
  }

  /** Guarda pocas vistas previas: cada una tiene el Excel completo en memoria. */
  private keep(previewId: string, stored: Stored): void {
    this.previews.set(previewId, stored)
    while (this.previews.size > MAX_PREVIEWS) {
      const oldest = this.previews.keys().next().value
      if (oldest === undefined) break
      this.previews.delete(oldest)
    }
  }

  private toPreview(previewId: string): ImportPreview {
    const { fileName, cutoffDay, computation: c } = this.get(previewId)
    return {
      previewId,
      fileName,
      cutoffDate: dayToIso(cutoffDay),
      summaries: c.summaries,
      sheetsFound: c.sheetsFound,
      sheetsMissing: c.sheetsMissing,
      errors: c.errors,
      warnings: c.warnings,
      skippedByReason: c.skippedByReason,
      mismatchSample: c.mismatchSample,
      unknownFcps: c.unknownFcps,
      fcpCount: c.fcps.length,
      fcpsWithOutOfZone: c.fcpsWithOutOfZone,
      totalOutOfZone: c.summaries.reduce((n, s) => n + s.outOfZone, 0),
      canPublish: c.canPublish
    }
  }
}
