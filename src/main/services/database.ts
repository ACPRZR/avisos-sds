import { Client } from 'pg'
import {
  rawReportFromDatabase,
  type DbCutoffRows,
  type DbGiftRow,
  type DbLetterRow,
  type DbMasterRow,
  type DbNotWritingRow,
  type DbUpdateRow
} from '@shared/domain/indicators/database-sheets'
import type { RawReport } from '@shared/domain/indicators/types'
import { AppError } from '@shared/errors'
import type { DbConnection, DbCutoff, DbStatus } from '@shared/ipc-contract'

/**
 * Lectura de la base avisos_sds (US11, plan §3.2). Solo en el main y solo en la PC del admin.
 * - La contraseña NO pasa por la app: `pg` la busca en PGPASSWORD o en pgpass.conf.
 * - Conexión corta por operación, y todas las consultas de un corte en UNA transacción de
 *   solo lectura (foto consistente aunque alguien esté cargando otro corte).
 * - Fechas como texto 'aaaa-mm-dd' (sin zona horaria); `numeric` como float8.
 */

const CONNECT_TIMEOUT_MS = 8_000
const STATEMENT_TIMEOUT_MS = 60_000
const PGPASS_HINT = '%APPDATA%\\postgresql\\pgpass.conf'

/** Error de pg → mensaje en español, sin datos personales. */
export function databaseError(e: unknown, conn: DbConnection): AppError {
  const err = e as { code?: string; message?: string }
  const code = err.code ?? ''
  const message = err.message ?? ''
  const where = `${conn.host}:${conn.port}`
  if (code === '28P01' || code === '28000')
    return new AppError(
      'database',
      `La contraseña del usuario "${conn.user}" no coincide. Actualízala en ${PGPASS_HINT} (formato servidor:puerto:*:usuario:contraseña).`
    )
  if (/password must be a string|no password supplied/i.test(message))
    return new AppError(
      'database',
      `No encontré la contraseña para ${conn.user}@${where}. Agrégala en ${PGPASS_HINT} (formato servidor:puerto:*:usuario:contraseña).`
    )
  if (code === 'ECONNREFUSED')
    return new AppError(
      'database',
      `No hay un servidor PostgreSQL en ${where}. ¿Está encendido el servicio?`
    )
  if (code === 'ENOTFOUND')
    return new AppError('database', `No se encontró el servidor ${conn.host}.`)
  if (/timeout/i.test(message) || code === 'ETIMEDOUT')
    return new AppError('database', `La base en ${where} no respondió a tiempo.`)
  if (code === '3D000')
    return new AppError('database', `No existe la base "${conn.database}" en ${where}.`)
  if (code === '42P01' || code === '3F000')
    return new AppError(
      'database',
      'Faltan tablas del esquema en la base. ¿Se ejecutó db/crear_base.sql?'
    )
  if (code === '42501')
    return new AppError(
      'database',
      `El usuario "${conn.user}" no tiene permiso para leer las tablas.`
    )
  if (e instanceof AppError) return e
  return new AppError('database', 'No se pudo leer la base de datos.')
}

export async function withClient<T>(
  conn: DbConnection,
  fn: (client: Client) => Promise<T>
): Promise<T> {
  const client = new Client({
    host: conn.host,
    port: conn.port,
    database: conn.database,
    user: conn.user,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    statement_timeout: STATEMENT_TIMEOUT_MS,
    application_name: 'Indicadores'
  })
  try {
    await client.connect()
    return await fn(client)
  } catch (e) {
    throw databaseError(e, conn)
  } finally {
    await client.end().catch(() => undefined)
  }
}

const SQL_CUTOFFS = `
  SELECT c.id,
         to_char(c.cutoff_date, 'YYYY-MM-DD') AS cutoff_date,
         to_char(c.loaded_at, 'YYYY-MM-DD"T"HH24:MI:SS') AS loaded_at,
         count(s.source)::int AS files,
         coalesce(sum(s.rows_loaded), 0)::int AS rows_loaded,
         coalesce(sum(s.rows_rejected), 0)::int AS rows_rejected
  FROM indicators.cutoff c
  LEFT JOIN indicators.source_file s ON s.cutoff_id = c.id
  GROUP BY c.id
  ORDER BY c.cutoff_date DESC
  LIMIT 60`

const SQL_MASTER = `
  SELECT f.code AS fcp, m.full_name AS manager_pf, p.full_name AS pf, a.zone AS zona, s.full_name AS sds
  FROM org.fcp f
  JOIN org.pf_assignment a ON a.pf_id = f.pf_id
  JOIN org.staff_member p ON p.id = a.pf_id
  JOIN org.staff_member m ON m.id = a.manager_id
  JOIN org.staff_member s ON s.id = a.sds_id
  ORDER BY f.code`

const SQL_NOT_WRITING = `
  SELECT n.participant_id, p.fcp_code AS fcp, n.writing_status, n.months_without_writing,
         n.pending_relational_comm, n.pending_intro_comm
  FROM indicators.not_writing n
  JOIN indicators.participant p ON p.id = n.participant_id
  WHERE n.cutoff_id = $1
  ORDER BY n.participant_id`

const SQL_LETTERS = `
  SELECT p.fcp_code AS fcp, l.participant_id, l.letter_id, l.category, l.status,
         (SELECT string_agg(t.type, ';' ORDER BY t.type)
            FROM indicators.letter_type t
           WHERE t.cutoff_id = l.cutoff_id AND t.letter_id = l.letter_id) AS types,
         l.ibl_status,
         to_char(l.print_allowed_on, 'YYYY-MM-DD') AS print_allowed_on,
         to_char(l.printed_on, 'YYYY-MM-DD') AS printed_on,
         to_char(l.returned_on, 'YYYY-MM-DD') AS returned_on
  FROM indicators.letter l
  JOIN indicators.participant p ON p.id = l.participant_id
  WHERE l.cutoff_id = $1
  ORDER BY l.category, l.letter_id`

const SQL_UPDATES = `
  SELECT p.fcp_code AS fcp, u.participant_id, u.sponsorship_status, u.age,
         to_char(u.last_review_on, 'YYYY-MM-DD') AS last_review_on, u.review_status
  FROM indicators.update_review u
  JOIN indicators.participant p ON p.id = u.participant_id
  WHERE u.cutoff_id = $1
  ORDER BY u.participant_id`

const SQL_GIFTS = `
  SELECT g.fcp_code AS fcp, g.participant_id, g.gift_id, g.record_type, g.gift_type, g.sub_type,
         g.status, to_char(g.opened_on, 'YYYY-MM-DD') AS opened_on, g.amount::float8 AS amount
  FROM indicators.gift g
  WHERE g.cutoff_id = $1
  ORDER BY g.gift_id`

type CutoffRow = {
  id: number
  cutoff_date: string
  loaded_at: string | null
  files: number
  rows_loaded: number
  rows_rejected: number
}

export class DatabaseReportSource {
  readonly id = 'database' as const

  constructor(private readonly conn: DbConnection) {}

  async listCutoffs(): Promise<DbCutoff[]> {
    return withClient(this.conn, async (client) => {
      const { rows } = await client.query<CutoffRow>(SQL_CUTOFFS)
      return rows.map((r) => ({
        id: r.id,
        cutoffDate: r.cutoff_date,
        loadedAt: r.loaded_at,
        files: r.files,
        rowsLoaded: r.rows_loaded,
        rowsRejected: r.rows_rejected
      }))
    })
  }

  /** Lee un corte completo y lo devuelve como `RawReport` (mismas hojas que el Excel). */
  async load(cutoffId: number): Promise<{ raw: RawReport; cutoffDate: string }> {
    const rows = await withClient(this.conn, async (client): Promise<DbCutoffRows> => {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
      try {
        const cut = await client.query<{ d: string }>(
          `SELECT to_char(cutoff_date, 'YYYY-MM-DD') AS d FROM indicators.cutoff WHERE id = $1`,
          [cutoffId]
        )
        if (cut.rows.length === 0)
          throw new AppError('not_found', 'Ese corte ya no existe en la base.')
        const [master, notWriting, letters, updates, gifts] = [
          (await client.query<DbMasterRow>(SQL_MASTER)).rows,
          (await client.query<DbNotWritingRow>(SQL_NOT_WRITING, [cutoffId])).rows,
          (await client.query<DbLetterRow>(SQL_LETTERS, [cutoffId])).rows,
          (await client.query<DbUpdateRow>(SQL_UPDATES, [cutoffId])).rows,
          (await client.query<DbGiftRow>(SQL_GIFTS, [cutoffId])).rows
        ]
        return { cutoffDate: cut.rows[0].d, master, notWriting, letters, updates, gifts }
      } finally {
        await client.query('COMMIT').catch(() => undefined)
      }
    })
    return { raw: rawReportFromDatabase(rows), cutoffDate: rows.cutoffDate }
  }
}

/** Estado para la pantalla: si no hay conexión configurada, no intenta conectarse. */
export async function databaseStatus(conn: DbConnection | null): Promise<DbStatus> {
  if (!conn) return { connection: null, ok: false, error: null, cutoffs: [] }
  try {
    const cutoffs = await new DatabaseReportSource(conn).listCutoffs()
    return { connection: conn, ok: true, error: null, cutoffs }
  } catch (e) {
    return {
      connection: conn,
      ok: false,
      error: e instanceof AppError ? e.message : 'No se pudo leer la base de datos.',
      cutoffs: []
    }
  }
}
