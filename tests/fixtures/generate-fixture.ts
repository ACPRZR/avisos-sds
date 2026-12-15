import * as XLSX from 'xlsx'

/**
 * Excel SINTÉTICO con las hojas y encabezados reales del Reporte_Indicadores (T027).
 * Ningún dato es real. Incluye casos borde con conteos esperados conocidos (FIXTURE_EXPECTED).
 * Autocontenido a propósito (solo importa xlsx): así describe el formato del Excel sin depender
 * de `columns.ts`, y las pruebas verifican que el código lo entienda.
 * Para generar el archivo: npm run fixture -- <ruta.xlsx>
 */

const MS_DAY = 86_400_000
const CUTOFF_DAY = Date.UTC(2026, 11, 14) / MS_DAY
const serial = (day: number): number => day + 25_569
/** Fecha `n` días antes del corte (negativo = después), como serie de Excel. */
const daysAgo = (n: number): number => serial(CUTOFF_DAY - n)
/** Mismo día del mes, `m` meses antes del corte. */
const monthsAgo = (m: number): number => serial(Math.round(Date.UTC(2026, 11 - m, 14) / MS_DAY))

type Row = (string | number)[]

const LISTA: Row[] = [
  ['FCP', 'Manager PF', 'PF', 'Zona', 'SDS Associate'],
  ['PE0001', 'Gerente Uno', 'PF Norte 1', 'Norte', 'SDS Uno'],
  ['PE0002', 'Gerente Uno', 'PF Norte 2', 'Norte', 'SDS Uno'],
  ['PE0003', 'Gerente Dos', 'PF Lima 1', 'Lima', 'SDS Dos'],
  ['PE0004', 'Gerente Dos', 'PF Centro 1', 'Centro', 'SDS Tres']
]

const NO_ESCRIBEN: Row[] = [
  [
    'ID Participante',
    'Nombre Participante',
    'Estado',
    'Meses sin escribir',
    'Indicador',
    'Carta relacional pendiente',
    'Carta presentación pendiente',
    'FCP',
    'Zona',
    'SDS',
    'PF'
  ],
  [
    'PE0001001',
    'Niña Uno',
    'Ha escrito antes',
    9,
    'Atraso',
    'Sí',
    'No',
    'PE0001',
    'Norte',
    'SDS Uno',
    'PF Norte 1'
  ],
  [
    'PE0001002',
    'Niño Dos',
    'Ha escrito antes',
    7,
    'Por vencer',
    'No',
    'No',
    'PE0001',
    'Norte',
    'SDS Uno',
    'PF Norte 1'
  ],
  [
    'PE0002001',
    'Niña Tres',
    'Ha escrito antes',
    12,
    'Atraso',
    'No',
    'Sí',
    'PE0002',
    'Norte',
    'SDS Uno',
    'PF Norte 2'
  ],
  // FCP que no está en "Lista (no borrar)": se acepta y se advierte.
  ['PE0099001', 'Niño Cuatro', 'Ha escrito antes', 10, 'Atraso', 'No', 'No', 'PE0099', '', '', ''],
  // Sin ID: se descarta.
  ['', 'Sin ID', '', 8, 'Atraso', '', '', '', '', '', '']
]

const LETTER_HEADERS = [
  'FCP',
  'ID Participante',
  'Nombre de la cuenta',
  'ID Carta',
  'Estatus',
  'Tipo de Comunicación',
  'Fecha en la que se Permite la Impresión',
  'Fecha de Impresión',
  'Fecha de Regreso en la Oficina de Campo',
  'Estado de Carta IBL'
]

/** allowed / printed / returned en días antes del corte ('' = vacío). Vencimiento y Días son fórmulas: van vacías. */
function letter(
  fcp: string,
  id: string,
  allowed: number | '',
  printed: number | '',
  returned: number | '',
  ibl: string,
  indicador: string,
  withReceived: boolean
): Row {
  const d = (n: number | ''): number | string => (n === '' ? '' : daysAgo(n))
  return [
    fcp,
    id,
    'Cuenta Ficticia',
    `L-${id}`,
    'Impreso y enviado a la ICP',
    'Carta de Presentación',
    d(allowed),
    d(printed),
    d(returned),
    ibl,
    ...(withReceived ? [''] : []),
    '',
    '',
    indicador,
    'Norte',
    'SDS Uno',
    'PF Norte 1'
  ]
}

const PRESENTACION: Row[] = [
  // Encabezado en la fila 3: dos filas de título arriba.
  ['Reporte de cartas de presentación (sintético)'],
  [],
  [
    ...LETTER_HEADERS,
    'Recibido en la Oficina de Campo',
    'Vencimiento',
    'Días en atraso',
    'Indicador',
    'Zona',
    'SDS',
    'PF'
  ],
  letter('PE0001', 'PE0001003', 60, 50, 3, 'Sin Acceso', 'Atraso', true), // regresó hace 3 días → 3 de atraso
  letter('PE0002', 'PE0002002', 40, 20, '', 'Permitido', 'Atraso', true), // impresa + 15 → 5 de atraso
  letter('PE0002', 'PE0002003', 40, 20, '', 'Sin Acceso', 'Por vencer', true), // impresa + 30 → faltan 10
  // permite + 15 = corte → 0 días: EN zona. El Excel dice "Atraso": diferencia intencional.
  letter('PE0003', 'PE0003001', 15, '', '', 'Permitido', 'Atraso', true),
  letter('PE0003', 'PE0003002', 31, '', '', 'Sin Acceso', 'Atraso', true) // permite + 30 → 1 de atraso
]

const RELACIONALES: Row[] = [
  [...LETTER_HEADERS, 'Vencimiento', 'Días en atraso', 'Indicador', 'Zona', 'SDS', 'PF'],
  letter('PE0001', 'PE0001004', 100, 90, '', 'Solo Lectura', 'Atraso', false), // 60 de atraso
  letter('PE0004', 'PE0004001', 10, 5, '', 'Pendiente', 'Por vencer', false), // faltan 25
  letter('PE0004', 'PE0004002', 50, '', '', 'Permitido', 'Atraso', false) // 35 de atraso
]

function update(fcp: string, id: string, status: string, months: number, indicador: string): Row {
  return [
    fcp,
    id,
    'Nombre Ficticio',
    status,
    10,
    monthsAgo(months),
    '',
    'Aprobada',
    '',
    indicador,
    'Norte',
    'SDS Uno',
    'PF Norte 1'
  ]
}

const ACTUALIZACIONES: Row[] = [
  [
    'FCP',
    'ID Participante',
    'Nombre Participante',
    'Estado del Patrocinio',
    'Edad',
    'Fecha de la Última Revisión',
    'Fecha de la Última Foto',
    'Estatus de la Revisión',
    'Meses atraso',
    'Indicador',
    'Zona',
    'SDS',
    'PF'
  ],
  update('PE0001', 'PE0001005', 'Patrocinado', 19, 'Atraso'),
  update('PE0001', 'PE0001006', 'Patrocinado', 18, 'Por vencer'), // exactamente 18: en zona
  update('PE0002', 'PE0002004', 'Patrocinado', 30, 'Atraso Excesivo'),
  update('PE0003', 'PE0003003', 'No Patrocinado', 20, 'Atraso'),
  update('PE0003', 'PE0003004', '', 25, 'Atraso Excesivo'), // sin estado → no patrocinado
  update('PE0004', 'PE0004003', 'None', 5, 'Por vencer'), // "None" → no patrocinado
  update('PE0001', '', 'Patrocinado', 40, 'Atraso Excesivo'), // sin ID: se descarta
  update('PE0004', 'PE0004004', 'Suspendido', 30, 'Atraso Excesivo') // estado desconocido: se descarta
]

function gift(
  fcp: string,
  id: string,
  giftId: string,
  type: string,
  days: number,
  indicador: string
): Row {
  return [
    fcp,
    id,
    giftId,
    type,
    'Birthday',
    'Money',
    'En Proceso',
    days,
    50,
    indicador,
    'Norte',
    'SDS Uno',
    'PF Norte 1'
  ]
}

const REGALOS: Row[] = [
  [
    'FCP',
    'ID Participante',
    'Regalo ID',
    'Tipo de registro',
    'Gift Type',
    'Gift Sub-Type',
    'Estatus del Regalo',
    'Días Abierto',
    'Monto del Regalo',
    'Indicador',
    'Zona',
    'SDS',
    'PF'
  ],
  gift('PE0001', 'PE0001007', 'G-1', 'Participant Gift', 80, 'Atraso'),
  gift('PE0002', 'PE0002005', 'G-2', 'Family Gift', 74, 'Por vencer'), // exactamente 74: en zona
  gift('PE0003', '', 'G-3', 'Project Gift', 100, 'Atraso'), // sin ID → pendiente del FCP
  gift('PE0004', '', 'G-4', 'Project Gift', 10, 'Por vencer')
]

export const FIXTURE_SHEETS: Record<string, Row[]> = {
  Dashboard: [['Resumen (hoja que la app ignora)']],
  NoEscriben: NO_ESCRIBEN,
  Presentación: PRESENTACION,
  Relacionales: RELACIONALES,
  Actualizaciones: ACTUALIZACIONES,
  Regalos: REGALOS,
  'Lista (no borrar)': LISTA
}

/** Conteos que la app debe obtener con fecha de corte 2026-12-14. */
export const FIXTURE_EXPECTED = {
  cutoffDate: '2026-12-14',
  byIndicator: {
    no_escriben: {
      rows: 4,
      outOfZone: 3,
      severe: 0,
      fcpLevelOutOfZone: 0,
      skipped: 1,
      mismatches: 0
    },
    cartas_presentacion: {
      rows: 5,
      outOfZone: 3,
      severe: 0,
      fcpLevelOutOfZone: 0,
      skipped: 0,
      mismatches: 1
    },
    cartas_relacionales: {
      rows: 3,
      outOfZone: 2,
      severe: 0,
      fcpLevelOutOfZone: 0,
      skipped: 0,
      mismatches: 0
    },
    act_patrocinados: {
      rows: 3,
      outOfZone: 2,
      severe: 1,
      fcpLevelOutOfZone: 0,
      skipped: 1,
      mismatches: 0
    },
    act_no_patrocinados: {
      rows: 3,
      outOfZone: 2,
      severe: 1,
      fcpLevelOutOfZone: 0,
      skipped: 1,
      mismatches: 0
    },
    regalos: { rows: 4, outOfZone: 2, severe: 0, fcpLevelOutOfZone: 1, skipped: 0, mismatches: 0 }
  },
  totalOutOfZone: 14,
  fcpsWithOutOfZone: 5,
  unknownFcps: ['PE0099'],
  masterFcps: 4
} as const

export type FixtureOptions = {
  /** Quitar una hoja (para probar errores bloqueantes). */
  omitSheet?: string
  /** Quitar una columna de una hoja. */
  dropColumn?: { sheet: string; column: string }
}

/** Arma el libro y lo devuelve como bytes .xlsx. */
export function buildFixtureWorkbook(opts: FixtureOptions = {}): Uint8Array {
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(FIXTURE_SHEETS)) {
    if (name === opts.omitSheet) continue
    let data = rows
    const drop = opts.dropColumn
    if (drop && drop.sheet === name) {
      const header = rows.findIndex((r) => r.includes(drop.column))
      const col = rows[header].indexOf(drop.column)
      data = rows.map((r) => r.filter((_, i) => i !== col))
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), name)
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Uint8Array
}
