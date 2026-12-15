import { updatesIndicator } from './updates'

/**
 * Act. no patrocinados (spec §6): Estado = "No Patrocinado" + filas SIN estado.
 * En el Excel del 14-dic "sin estado" son celdas vacías y también el texto "None":
 * con ambos se obtienen exactamente los 293 fuera de zona de spec §6.1.
 * TODO(Q1): confirmar el criterio (944 incluyendo "sin estado" vs. 726 de la tabla dinámica).
 */
const NO_SPONSOR = new Set(['no patrocinado', '', 'none'])

export const actNoPatrocinados = updatesIndicator({
  id: 'act_no_patrocinados',
  label: 'Act. no patrocinados',
  shortLabel: 'Act. no patroc.',
  accepts: (status) =>
    NO_SPONSOR.has(status) ? 'yes' : status === 'patrocinado' ? 'no' : 'unknown'
})
