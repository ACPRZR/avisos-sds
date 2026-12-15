import type { IndicatorId } from '../types'
import { actNoPatrocinados } from './act-no-patrocinados'
import { actPatrocinados } from './act-patrocinados'
import { cartasPresentacion } from './cartas-presentacion'
import { cartasRelacionales } from './cartas-relacionales'
import { noEscriben } from './no-escriben'
import { regalos } from './regalos'
import type { IndicatorDefinition } from './types'

/**
 * Registro de indicadores (FR-011): agregar uno = crear su archivo y sumarlo aquí.
 * Las pantallas no cambian: recorren este registro.
 */
export const INDICATORS: readonly IndicatorDefinition[] = [
  noEscriben,
  cartasRelacionales,
  cartasPresentacion,
  actPatrocinados,
  actNoPatrocinados,
  regalos
]

export function indicatorById(id: IndicatorId): IndicatorDefinition | undefined {
  return INDICATORS.find((d) => d.id === id)
}
