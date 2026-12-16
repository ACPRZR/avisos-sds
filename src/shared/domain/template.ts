import { INDICATOR_IDS, INDICATOR_LABELS } from './indicator-ids'
import type { IndicatorId } from './types'

/**
 * Plantillas de mensaje (T045, spec §8). Variables: {contacto} {fcp} {zona} {fecha_reporte} {total}
 * {detalle} {usuario}. {detalle} = una línea "• Indicador: n" por cada indicador con n > 0, con los
 * nombres del aviso (`INDICATOR_LABELS[id].notice`).
 * Las variables desconocidas quedan tal cual (así se nota el error al revisar el mensaje).
 */

export type TemplateVars = {
  contacto: string
  fcp: string
  /** Zona de la FCP según `Lista (no borrar)`. */
  zona: string
  fecha_reporte: string
  usuario: string
  counts: Partial<Record<IndicatorId, number>>
  /** Variables propias de un tipo de aviso, p. ej. {participante} (FR-124). */
  more?: Record<string, string>
}

export function detailLines(counts: Partial<Record<IndicatorId, number>>): string {
  return INDICATOR_IDS.filter((id) => (counts[id] ?? 0) > 0)
    .map((id) => `• ${INDICATOR_LABELS[id].notice}: ${counts[id]}`)
    .join('\n')
}

export function renderTemplate(body: string, vars: TemplateVars): string {
  const total = Object.values(vars.counts).reduce((n, v) => n + (v ?? 0), 0)
  const values: Record<string, string> = {
    contacto: vars.contacto,
    fcp: vars.fcp,
    zona: vars.zona,
    fecha_reporte: vars.fecha_reporte,
    usuario: vars.usuario,
    total: String(total),
    detalle: detailLines(vars.counts),
    ...vars.more
  }
  return body.replace(/\{([a-z_]+)\}/g, (match, name: string) => values[name] ?? match)
}
