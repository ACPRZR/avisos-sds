import type { EpochDay } from './dates'
import { DEFAULT_ZONES } from './defaults'
import { INDICATORS } from './indicators'
import { readMasterList, type FcpMaster } from './indicators/master-list'
import { findSheet, locateTable } from './indicators/table'
import type { ExcelMismatch, RawReport, SkippedRow } from './indicators/types'
import type { IndicatorId, Pending, Settings, Snapshot, ZoneRule } from './types'

/**
 * Importación de un reporte (T031, plan §7): ejecuta cada indicador sobre los datos crudos,
 * evalúa las zonas con la fecha de corte, compara con la columna `Indicador` del Excel y arma
 * lo necesario para la vista previa y el snapshot. Función pura: no lee archivos.
 */

export type IndicatorStatus = 'ok' | 'missing_sheet' | 'missing_columns' | 'disabled'

export type IndicatorSummary = {
  id: IndicatorId
  label: string
  sheet: string
  status: IndicatorStatus
  missingColumns: string[]
  /** Pendientes leídos (en zona + fuera de zona). */
  rows: number
  outOfZone: number
  /** Actualizaciones: "Atraso Excesivo". */
  severe: number
  /** Pendientes fuera de zona sin ID (nivel FCP, p. ej. Project Gifts). */
  fcpLevelOutOfZone: number
  skipped: number
  mismatches: number
  excelCompared: number
}

export type SkippedGroup = { indicatorId: IndicatorId; reason: string; count: number }

export type ImportComputation = {
  summaries: IndicatorSummary[]
  sheetsFound: string[]
  sheetsMissing: string[]
  /** Bloquean la publicación (US1-3). */
  errors: string[]
  warnings: string[]
  skippedByReason: SkippedGroup[]
  skippedSample: SkippedRow[]
  mismatchSample: ExcelMismatch[]
  unknownFcps: string[]
  fcps: Snapshot['fcps']
  pendings: Pending[]
  fcpsWithOutOfZone: number
  canPublish: boolean
}

export type ImportOptions = {
  cutoffDay: EpochDay
  settings: Pick<Settings, 'zones' | 'enabledIndicators'>
}

const SAMPLE_SIZE = 50

/** La regla configurada si es del tipo correcto; si no, la de spec §6.1. */
function ruleFor(id: IndicatorId, zones: Settings['zones']): ZoneRule {
  const configured = zones[id]
  const fallback = DEFAULT_ZONES[id]
  return configured && configured.kind === fallback.kind ? configured : fallback
}

function emptySummary(
  id: IndicatorId,
  label: string,
  sheet: string,
  status: IndicatorStatus
): IndicatorSummary {
  return {
    id,
    label,
    sheet,
    status,
    missingColumns: [],
    rows: 0,
    outOfZone: 0,
    severe: 0,
    fcpLevelOutOfZone: 0,
    skipped: 0,
    mismatches: 0,
    excelCompared: 0
  }
}

export function runImport(raw: RawReport, opts: ImportOptions): ImportComputation {
  const errors = new Set<string>()
  const warnings: string[] = []
  const pendings: Pending[] = []
  const skipped: SkippedRow[] = []
  const mismatches: ExcelMismatch[] = []
  const sheetsMissing = new Set<string>()

  const master = readMasterList(raw)
  if (!master.ok) errors.add(master.error)
  const masterFcps: Map<string, FcpMaster> = master.ok ? master.fcps : new Map()

  const enabled = new Set(opts.settings.enabledIndicators)

  const summaries = INDICATORS.map((def): IndicatorSummary => {
    if (!enabled.has(def.id)) return emptySummary(def.id, def.label, def.sheet, 'disabled')

    const sheet = findSheet(raw, def.sheet)
    if (!sheet) {
      sheetsMissing.add(def.sheet)
      errors.add(`Falta la hoja "${def.sheet}".`)
      return emptySummary(def.id, def.label, def.sheet, 'missing_sheet')
    }

    const located = locateTable(sheet, def.requiredColumns)
    if ('missing' in located) {
      errors.add(`En la hoja "${def.sheet}" faltan las columnas: ${located.missing.join(', ')}.`)
      return {
        ...emptySummary(def.id, def.label, def.sheet, 'missing_columns'),
        missingColumns: located.missing
      }
    }

    const result = def.parse(located.table, {
      cutoffDay: opts.cutoffDay,
      rule: ruleFor(def.id, opts.settings.zones)
    })
    pendings.push(...result.pendings)
    skipped.push(...result.skipped)
    mismatches.push(...result.mismatches)

    const out = result.pendings.filter((p) => p.outOfZone)
    return {
      ...emptySummary(def.id, def.label, def.sheet, 'ok'),
      rows: result.pendings.length,
      outOfZone: out.length,
      severe: out.filter((p) => p.severe).length,
      fcpLevelOutOfZone: out.filter((p) => p.participantId === null).length,
      skipped: result.skipped.length,
      mismatches: result.mismatches.length,
      excelCompared: result.excelCompared
    }
  })

  // FCP que aparecen en los pendientes pero no en el maestro: se aceptan igual (plan §7) y se avisa.
  const pendingFcps = new Set(pendings.map((p) => p.fcpCode))
  const unknownFcps = master.ok ? [...pendingFcps].filter((c) => !masterFcps.has(c)).sort() : []
  if (unknownFcps.length > 0) {
    const list = unknownFcps.slice(0, 10).join(', ') + (unknownFcps.length > 10 ? '…' : '')
    const one = unknownFcps.length === 1
    warnings.push(
      `${unknownFcps.length} FCP ${one ? 'no está' : 'no están'} en "Lista (no borrar)": ${list}. ` +
        `Se ${one ? 'publica' : 'publican'} igual, sin PF, SDS ni Zona.`
    )
  }

  if (mismatches.length > 0) {
    const one = mismatches.length === 1
    warnings.push(
      `${mismatches.length} ${one ? 'fila no coincide' : 'filas no coinciden'} con la columna "Indicador" del Excel. ` +
        'Es normal si la fecha de corte no es la misma con la que se guardó el Excel.'
    )
  }

  if (errors.size === 0 && pendings.length === 0) warnings.push('El archivo no tiene pendientes.')

  const groups = new Map<string, SkippedGroup>()
  for (const s of skipped) {
    const key = `${s.indicatorId}|${s.reason}`
    const g = groups.get(key) ?? { indicatorId: s.indicatorId, reason: s.reason, count: 0 }
    g.count++
    groups.set(key, g)
  }

  const fcps: Snapshot['fcps'] = [
    ...[...masterFcps.values()].map((f) => ({
      code: f.code,
      name: f.name,
      managerPf: f.managerPf,
      pf: f.pf,
      zona: f.zona,
      sds: f.sds
    })),
    ...unknownFcps.map((code) => ({ code, name: '' }))
  ]

  return {
    summaries,
    sheetsFound: raw.sheets.map((s) => s.name),
    sheetsMissing: [...sheetsMissing],
    errors: [...errors],
    warnings,
    skippedByReason: [...groups.values()].sort((a, b) => b.count - a.count),
    skippedSample: skipped.slice(0, SAMPLE_SIZE),
    mismatchSample: mismatches.slice(0, SAMPLE_SIZE),
    unknownFcps,
    fcps,
    pendings,
    fcpsWithOutOfZone: new Set(pendings.filter((p) => p.outOfZone).map((p) => p.fcpCode)).size,
    canPublish: errors.size === 0
  }
}
