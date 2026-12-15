import { INDICATOR_IDS, INDICATOR_LABELS } from './indicator-ids'
import type { IndicatorId } from './types'

/**
 * Plantillas de mensaje (T045, spec §8). Variables: {contacto} {fcp} {fecha_reporte} {total}
 * {detalle} {usuario}. {detalle} = una línea "• Indicador: n" por cada indicador con n > 0.
 * Las variables desconocidas quedan tal cual (así se nota el error al revisar el mensaje).
 */

export type TemplateVars = {
  contacto: string
  fcp: string
  fecha_reporte: string
  usuario: string
  counts: Partial<Record<IndicatorId, number>>
}

export function detailLines(counts: Partial<Record<IndicatorId, number>>): string {
  return INDICATOR_IDS.filter((id) => (counts[id] ?? 0) > 0)
    .map((id) => `• ${INDICATOR_LABELS[id].label}: ${counts[id]}`)
    .join('\n')
}

export function renderTemplate(body: string, vars: TemplateVars): string {
  const total = Object.values(vars.counts).reduce((n, v) => n + (v ?? 0), 0)
  const values: Record<string, string> = {
    contacto: vars.contacto,
    fcp: vars.fcp,
    fecha_reporte: vars.fecha_reporte,
    usuario: vars.usuario,
    total: String(total),
    detalle: detailLines(vars.counts)
  }
  return body.replace(/\{([a-z_]+)\}/g, (match, name: string) => values[name] ?? match)
}
