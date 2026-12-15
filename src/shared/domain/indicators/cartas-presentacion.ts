import { SHEETS } from './columns'
import { letterIndicator } from './letters'

/** Cartas de presentación (spec §6): cada fila con ID = 1 pendiente; fuera de zona si el vencimiento ya pasó. */
export const cartasPresentacion = letterIndicator({
  id: 'cartas_presentacion',
  label: 'Cartas de presentación',
  shortLabel: 'Presentación',
  sheet: SHEETS.presentacion
})
