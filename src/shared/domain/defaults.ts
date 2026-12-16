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

/** Plantilla inicial (spec §8, texto del equipo SDS del 16-dic). */
export const DEFAULT_TEMPLATE_BODY = [
  '¡Hola, prójimo! Le saluda {usuario}, asociado de apoyo de la zona {zona} 😊',
  'Revisando los pendientes de cada FCP, notamos que a la fecha, la {fcp} tiene los siguientes:',
  '',
  '{detalle}',
  '',
  'Le pido su apoyo para avanzar con los pendientes y hacerme saber si necesita soporte en algún proceso, estoy para servirle 🙌'
].join('\n')

/** Aviso por participante (FR-124, texto del equipo SDS del 16-dic). */
export const PARTICIPANT_TEMPLATE_ID = 'participante'
export const PARTICIPANT_TEMPLATE_BODY = [
  '¡Hola, prójimo! Estamos revisando los atrasos de la FCP y notamos lo siguiente sobre el participante {participante}:',
  '',
  '{pendientes_participante}',
  '',
  '¿Podría comentarnos si el participante se encuentra asistiendo con regularidad al programa? En caso requiera usted de apoyo para regularizar algún pendiente, no dude en contactarme'
].join('\n')

const participantTemplate = (): Templates['templates'][number] => ({
  id: PARTICIPANT_TEMPLATE_ID,
  name: 'Aviso por participante',
  body: PARTICIPANT_TEMPLATE_BODY,
  isDefault: false,
  kind: 'participant'
})

/** Plantillas iniciales anteriores: si el admin nunca las editó, se muestran ya con el texto nuevo. */
const LEGACY_DEFAULT_BODIES = [
  [
    'Hola {contacto}, le saluda {usuario} del equipo SDS.',
    'Según el reporte del {fecha_reporte}, el FCP {fcp} tiene {total} pendientes:',
    '{detalle}',
    '¿Nos ayuda a ponerlos al día? ¡Gracias!'
  ].join('\n')
]

/**
 * Al leer (el archivo no se reescribe: un archivo, un escritor; queda guardado cuando el admin guarde):
 * - la plantilla inicial anterior que nadie editó pasa al texto vigente;
 * - si falta la del aviso por participante (FR-124), se agrega la inicial.
 */
export function upgradeTemplates(templates: Templates): Templates {
  const legacy = (body: string): boolean =>
    LEGACY_DEFAULT_BODIES.includes(body.replace(/\r\n/g, '\n').trim())
  const missingParticipant = !templates.templates.some((t) => t.kind === 'participant')
  if (!missingParticipant && !templates.templates.some((t) => legacy(t.body))) return templates
  const list = templates.templates.map((t) =>
    legacy(t.body) ? { ...t, body: DEFAULT_TEMPLATE_BODY } : t
  )
  if (missingParticipant) {
    const taken = new Set(list.map((t) => t.id))
    const extra = participantTemplate()
    list.push(taken.has(extra.id) ? { ...extra, id: `${extra.id}-${list.length}` } : extra)
  }
  return { ...templates, templates: list }
}

export function defaultTemplates({ by, at }: Stamp): Templates {
  return {
    v: 1,
    rev: 1,
    updatedBy: by,
    updatedAt: at,
    templates: [
      { id: 'default', name: 'Aviso por FCP', body: DEFAULT_TEMPLATE_BODY, isDefault: true },
      participantTemplate()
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
