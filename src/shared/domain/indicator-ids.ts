/** Indicadores v1 (spec §6). Agregar uno = agregar su id aquí y su definición en `indicators/` (Fase 3). */
export const INDICATOR_IDS = [
  'no_escriben',
  'cartas_relacionales',
  'cartas_presentacion',
  'act_patrocinados',
  'act_no_patrocinados',
  'regalos'
] as const

type Id = (typeof INDICATOR_IDS)[number]

/**
 * Nombres visibles (spec §6), cortos para filtros y los del aviso de WhatsApp (`{detalle}`, spec §8).
 * Sin dependencias: lo usa también el renderer.
 */
export const INDICATOR_LABELS: Record<Id, { label: string; short: string; notice: string }> = {
  no_escriben: {
    label: 'No escriben',
    short: 'No escriben',
    notice: 'Participantes que no escriben'
  },
  cartas_relacionales: {
    label: 'Cartas relacionales',
    short: 'Relacionales',
    notice: 'Cartas relacionales pendientes'
  },
  cartas_presentacion: {
    label: 'Cartas de presentación',
    short: 'Presentación',
    notice: 'Cartas de presentación pendientes'
  },
  act_patrocinados: {
    label: 'Act. patrocinados',
    short: 'Act. patroc.',
    notice: 'Actualización de patrocinados'
  },
  act_no_patrocinados: {
    label: 'Act. no patrocinados',
    short: 'Act. no patroc.',
    notice: 'Actualización de no patrocinados'
  },
  regalos: { label: 'Regalos', short: 'Regalos', notice: 'Regalos' }
}
