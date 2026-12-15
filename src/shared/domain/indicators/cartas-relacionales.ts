import { SHEETS } from './columns'
import { letterIndicator } from './letters'

/** Cartas relacionales (spec §6): cada fila con ID = 1 pendiente; fuera de zona si el vencimiento ya pasó. */
export const cartasRelacionales = letterIndicator({
  id: 'cartas_relacionales',
  label: 'Cartas relacionales',
  shortLabel: 'Relacionales',
  sheet: SHEETS.relacionales
})
