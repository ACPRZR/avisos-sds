import { updatesIndicator } from './updates'

/** Act. patrocinados (spec §6): Estado del Patrocinio = "Patrocinado"; > 18 meses "Atraso", > 23 "Atraso Excesivo". */
export const actPatrocinados = updatesIndicator({
  id: 'act_patrocinados',
  label: 'Act. patrocinados',
  shortLabel: 'Act. patroc.',
  accepts: (status) => (status === 'patrocinado' ? 'yes' : 'no')
})
