// Exporta las 6 hojas del Reporte_Indicadores a CSV para cargarlas en Postgres con db/cargar_corte.sql.
// Uso: npm run db:csv -- <reporte.xlsx> <carpeta de salida>
//
// Los CSV llevan datos reales: la carpeta de salida tiene que estar FUERA del repositorio
// (el script se niega si no lo está). No exporta nombres de participantes ni de cuentas:
// no están en el esquema de la base. Fechas: número de serie de Excel → aaaa-mm-dd.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import * as XLSX from 'xlsx'

type Kind = 'text' | 'int' | 'num' | 'date'
type Column = { header: string; name: string; kind: Kind; optional?: boolean }
type Source = { file: string; sheet: string; columns: Column[] }

const col = (header: string, name: string, kind: Kind = 'text', optional = false): Column => ({
  header,
  name,
  kind,
  optional
})

const LETTER_COLUMNS: Column[] = [
  col('FCP', 'fcp'),
  col('ID Participante', 'participant_id'),
  col('ID Carta', 'letter_id'),
  col('Estatus', 'status'),
  col('Tipo de Comunicación', 'types'),
  col('Estado de Carta IBL', 'ibl_status'),
  col('Fecha en la que se Permite la Impresión', 'print_allowed_on', 'date'),
  col('Fecha de Impresión', 'printed_on', 'date'),
  col('Fecha de Regreso en la Oficina de Campo', 'returned_on', 'date'),
  col('Recibido en la Oficina de Campo', 'received_on', 'date', true),
  col('Vencimiento', 'due_on', 'date')
]

/** Una fuente por hoja; el orden de columnas es el de las tablas staging de db/cargar_corte.sql. */
const SOURCES: Source[] = [
  {
    file: 'lista.csv',
    sheet: 'Lista (no borrar)',
    columns: [
      col('FCP', 'fcp'),
      col('Manager PF', 'manager_pf'),
      col('PF', 'pf'),
      col('Zona', 'zona'),
      col('SDS Associate', 'sds')
    ]
  },
  {
    file: 'no_escriben.csv',
    sheet: 'NoEscriben',
    columns: [
      col('ID Participante', 'participant_id'),
      col('FCP', 'fcp'),
      col('Estado', 'writing_status'),
      col('Meses sin escribir', 'months_without_writing', 'int'),
      col('Carta relacional pendiente', 'pending_relational_comm'),
      col('Carta presentación pendiente', 'pending_intro_comm')
    ]
  },
  { file: 'presentacion.csv', sheet: 'Presentación', columns: LETTER_COLUMNS },
  { file: 'relacionales.csv', sheet: 'Relacionales', columns: LETTER_COLUMNS },
  {
    file: 'actualizaciones.csv',
    sheet: 'Actualizaciones',
    columns: [
      col('FCP', 'fcp'),
      col('ID Participante', 'participant_id'),
      col('Estado del Patrocinio', 'sponsorship_status'),
      col('Edad', 'age', 'int'),
      col('Fecha de la Última Revisión', 'last_review_on', 'date'),
      col('Fecha de la Última Foto', 'last_photo_on', 'date'),
      col('Estatus de la Revisión', 'review_status')
    ]
  },
  {
    file: 'regalos.csv',
    sheet: 'Regalos',
    columns: [
      col('FCP', 'fcp'),
      col('ID Participante', 'participant_id'),
      col('Regalo ID', 'gift_id'),
      col('Tipo de registro', 'record_type'),
      col('Gift Type', 'gift_type'),
      col('Gift Sub-Type', 'sub_type'),
      col('Estatus del Regalo', 'status'),
      col('Días Abierto', 'days_open', 'int'),
      col('Monto del Regalo', 'amount', 'num')
    ]
  }
]

/** Serie de Excel (sistema 1900) → aaaa-mm-dd. 25569 = 1970-01-01. */
function excelDate(serial: number): string {
  return new Date((Math.floor(serial) - 25569) * 86_400_000).toISOString().slice(0, 10)
}

function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

/** Convierte una celda; devuelve null si el tipo no corresponde (la fila se reporta como error). */
function convert(value: unknown, kind: Kind): string | null {
  if (value === null || value === undefined || value === '') return ''
  if (kind === 'text') return String(value).trim()
  if (typeof value !== 'number') return null
  if (kind === 'date') return excelDate(value)
  if (kind === 'int') return Number.isInteger(value) ? String(value) : null
  return String(value)
}

function main(): void {
  const [input, outArg] = process.argv.slice(2)
  if (!input || !outArg) {
    console.error('Uso: npm run db:csv -- <reporte.xlsx> <carpeta de salida>')
    process.exit(1)
  }
  const outDir = resolve(outArg)
  const repo = resolve(import.meta.dirname, '../..')
  if (!relative(repo, outDir).startsWith('..')) {
    console.error('La carpeta de salida está dentro del repositorio: los CSV llevan datos reales.')
    process.exit(1)
  }

  const wb = XLSX.read(readFileSync(input), { dense: true, cellDates: false })
  const outputs: { file: string; text: string; rows: number }[] = []
  const problems: string[] = []

  for (const source of SOURCES) {
    const ws = wb.Sheets[source.sheet]
    if (!ws) {
      problems.push(`Falta la hoja "${source.sheet}"`)
      continue
    }
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null })
    const header = (rows[0] ?? []).map((h) => (h === null ? '' : String(h).trim()))
    const index = source.columns.map((c) => header.indexOf(c.header))
    source.columns.forEach((c, i) => {
      if (index[i] < 0 && !c.optional)
        problems.push(`"${source.sheet}": falta la columna "${c.header}"`)
    })

    const lines = [['fila', ...source.columns.map((c) => c.name)].join(',')]
    let bad = 0
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r] ?? []
      const cells = source.columns.map((c, i) =>
        index[i] < 0 ? '' : convert(row[index[i]], c.kind)
      )
      if (cells.every((v) => v === '')) continue
      if (cells.some((v) => v === null)) {
        bad++
        continue
      }
      lines.push([String(r + 1), ...cells.map((v) => csvField(v as string))].join(','))
    }
    if (bad > 0) problems.push(`"${source.sheet}": ${bad} filas con un número o fecha inválidos`)
    outputs.push({ file: source.file, text: lines.join('\n') + '\n', rows: lines.length - 1 })
  }

  if (problems.length > 0) {
    console.error('No se escribió nada:\n- ' + problems.join('\n- '))
    process.exit(1)
  }
  mkdirSync(outDir, { recursive: true })
  for (const o of outputs) writeFileSync(join(outDir, o.file), o.text, 'utf8')
  console.log(`${basename(input)} → ${outDir}`)
  for (const o of outputs) console.log(`  ${o.file.padEnd(20)} ${o.rows} filas`)
}

main()
