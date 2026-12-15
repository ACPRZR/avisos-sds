/**
 * Hojas y encabezados del Excel Reporte_Indicadores (confirmados con el archivo del 14-dic).
 * Se comparan normalizados (sin tildes, minúsculas, sin espacios extra), así que "Presentacion"
 * y "Presentación" son iguales. Las columnas `Vencimiento`, `Días en atraso`, `Meses atraso`,
 * `Indicador`, `Zona`, `SDS` y `PF` son fórmulas del Excel: la app no depende de ellas.
 */

export const SHEETS = {
  noEscriben: 'NoEscriben',
  presentacion: 'Presentación',
  relacionales: 'Relacionales',
  actualizaciones: 'Actualizaciones',
  regalos: 'Regalos',
  lista: 'Lista (no borrar)'
} as const

export const COL = {
  id: 'ID Participante',
  fcp: 'FCP',
  /** Fórmula del Excel: "Por vencer" / "Atraso" / "Atraso Excesivo". Solo para comparar. */
  indicador: 'Indicador',

  noEscriben: {
    name: 'Nombre Participante',
    status: 'Estado',
    months: 'Meses sin escribir',
    relationalPending: 'Carta relacional pendiente',
    presentationPending: 'Carta presentación pendiente'
  },

  letters: {
    account: 'Nombre de la cuenta',
    letterId: 'ID Carta',
    status: 'Estatus',
    type: 'Tipo de Comunicación',
    allowed: 'Fecha en la que se Permite la Impresión',
    printed: 'Fecha de Impresión',
    returned: 'Fecha de Regreso en la Oficina de Campo',
    ibl: 'Estado de Carta IBL'
  },

  updates: {
    name: 'Nombre Participante',
    sponsorship: 'Estado del Patrocinio',
    age: 'Edad',
    lastReview: 'Fecha de la Última Revisión',
    reviewStatus: 'Estatus de la Revisión'
  },

  gifts: {
    giftId: 'Regalo ID',
    recordType: 'Tipo de registro',
    giftType: 'Gift Type',
    giftSubType: 'Gift Sub-Type',
    status: 'Estatus del Regalo',
    daysOpen: 'Días Abierto',
    amount: 'Monto del Regalo'
  },

  master: {
    fcp: 'FCP',
    managerPf: 'Manager PF',
    pf: 'PF',
    zona: 'Zona',
    sds: 'SDS Associate'
  }
} as const

/** Valores normalizados de la columna `Indicador` que el Excel considera fuera de zona. */
export const EXCEL_OUT_OF_ZONE = new Set(['atraso', 'atraso excesivo'])

/** Valores de "Estado de Carta IBL" que dan 15 días de gracia (el resto, 30). */
export const IBL_ALLOWED = 'permitido'
