import { INDICATOR_IDS } from './indicator-ids'
import type { IndicatorId, Manifest, Settings, Templates, Users, ZoneRule } from './types'

/** Valores con los que nace un espacio de datos (T022). Reglas de spec §6.1, pesos de §7, plantilla de §8. */

type Stamp = { by: string; at: string }

export function defaultManifest(minAppVersion: string, { by, at }: Stamp): Manifest {
  return { v: 1, schemaVersion: 1, minAppVersion, createdAt: at, createdBy: by }
}

const LETTERS = { kind: 'letter_overdue', graceAllowedDays: 15, graceOtherDays: 30 } as const
const REVIEWS = { kind: 'months_since_review', limit: 18, severeLimit: 23 } as const

/** Reglas de zona de spec §6.1. También son el respaldo si la configuración no trae alguna. */
export const DEFAULT_ZONES: Record<IndicatorId, ZoneRule> = {
  no_escriben: { kind: 'months_gt', limit: 7 },
  cartas_presentacion: { ...LETTERS },
  cartas_relacionales: { ...LETTERS },
  act_patrocinados: { ...REVIEWS },
  act_no_patrocinados: { ...REVIEWS },
  regalos: { kind: 'days_open_gt', limit: 74 }
}

export function defaultSettings({ by, at }: Stamp): Settings {
  return {
    v: 1,
    rev: 1,
    updatedBy: by,
    updatedAt: at,
    countryCode: '51',
    zones: structuredClone(DEFAULT_ZONES),
    urgency: { weightBreadth: 0.5, weightVolume: 0.5, minIntensity: 0.3 },
    recentNoticeWarningDays: 3,
    enabledIndicators: [...INDICATOR_IDS]
  }
}

export const DEFAULT_TEMPLATE_BODY = [
  'Hola {contacto}, le saluda {usuario} del equipo SDS.',
  'Según el reporte del {fecha_reporte}, el FCP {fcp} tiene {total} pendientes:',
  '{detalle}',
  '¿Nos ayuda a ponerlos al día? ¡Gracias!'
].join('\n')

export function defaultTemplates({ by, at }: Stamp): Templates {
  return {
    v: 1,
    rev: 1,
    updatedBy: by,
    updatedAt: at,
    templates: [
      { id: 'default', name: 'Aviso por FCP', body: DEFAULT_TEMPLATE_BODY, isDefault: true }
    ]
  }
}

/** Quien crea el espacio queda como primer admin (FR-071). */
export function initialUsers(
  creator: { username: string; displayName: string },
  { by, at }: Stamp
): Users {
  return {
    v: 1,
    rev: 1,
    updatedBy: by,
    updatedAt: at,
    users: [
      { username: creator.username, displayName: creator.displayName, role: 'admin', active: true }
    ]
  }
}
