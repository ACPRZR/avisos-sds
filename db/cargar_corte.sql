-- ============================================================================
-- Carga un corte diario en avisos_sds desde los 6 CSV de tools/db/excel-a-csv.mts.
--
-- Uso (una sola línea):
--   psql -U postgres -h localhost -W -d avisos_sds -v dir="C:/ruta/a/los/csv"
--        -v fecha=2026-12-14 -v archivo="Reporte Indicadores.xlsx" -f db\cargar_corte.sql
--
-- · Todo en UNA transacción: si algo falla, no queda nada a medias.
-- · Idempotente: cargar otra vez la misma fecha reemplaza los hechos de ese corte.
-- · org se actualiza con la Lista del día (el esquema guarda solo la asignación vigente).
-- · Filas que no cumplen una llave foránea se cuentan en source_file.rows_rejected.
-- ============================================================================
\set ON_ERROR_STOP on
\encoding UTF8
\cd :dir

BEGIN;

-- ── 1. Staging: los CSV tal cual ────────────────────────────────────────────
CREATE TEMP TABLE stg_lista (
  fila int, fcp text, manager_pf text, pf text, zona text, sds text
) ON COMMIT DROP;
CREATE TEMP TABLE stg_no_escriben (
  fila int, participant_id text, fcp text, writing_status text,
  months_without_writing int, pending_relational_comm text, pending_intro_comm text
) ON COMMIT DROP;
CREATE TEMP TABLE stg_cartas (
  fila int, fcp text, participant_id text, letter_id text, status text, types text,
  ibl_status text, print_allowed_on date, printed_on date, returned_on date,
  received_on date, due_on date, category text
) ON COMMIT DROP;
CREATE TEMP TABLE stg_actualizaciones (
  fila int, fcp text, participant_id text, sponsorship_status text, age int,
  last_review_on date, last_photo_on date, review_status text
) ON COMMIT DROP;
CREATE TEMP TABLE stg_regalos (
  fila int, fcp text, participant_id text, gift_id text, record_type text,
  gift_type text, sub_type text, status text, days_open int, amount numeric
) ON COMMIT DROP;

\copy stg_lista from 'lista.csv' with (format csv, header true)
\copy stg_no_escriben from 'no_escriben.csv' with (format csv, header true)
\copy stg_cartas (fila, fcp, participant_id, letter_id, status, types, ibl_status, print_allowed_on, printed_on, returned_on, received_on, due_on) from 'presentacion.csv' with (format csv, header true)
UPDATE stg_cartas SET category = 'presentacion' WHERE category IS NULL;
\copy stg_cartas (fila, fcp, participant_id, letter_id, status, types, ibl_status, print_allowed_on, printed_on, returned_on, received_on, due_on) from 'relacionales.csv' with (format csv, header true)
UPDATE stg_cartas SET category = 'relacional' WHERE category IS NULL;
\copy stg_actualizaciones from 'actualizaciones.csv' with (format csv, header true)
\copy stg_regalos from 'regalos.csv' with (format csv, header true)

-- Resumen por archivo de origen (lo que llegó / lo que entró).
CREATE TEMP TABLE resumen (source text PRIMARY KEY, sheet text, staged int, loaded int DEFAULT 0) ON COMMIT DROP;
INSERT INTO resumen (source, sheet, staged) VALUES
  ('lista',           'Lista (no borrar)', (SELECT count(*) FROM stg_lista)),
  ('no_escriben',     'NoEscriben',        (SELECT count(*) FROM stg_no_escriben)),
  ('presentacion',    'Presentacion',      (SELECT count(*) FROM stg_cartas WHERE category = 'presentacion')),
  ('relacionales',    'Relacionales',      (SELECT count(*) FROM stg_cartas WHERE category = 'relacional')),
  ('actualizaciones', 'Actualizaciones',   (SELECT count(*) FROM stg_actualizaciones)),
  ('regalos',         'Regalos',           (SELECT count(*) FROM stg_regalos));

-- ── 2. Corte del día (1 por fecha) ──────────────────────────────────────────
INSERT INTO indicators.cutoff (cutoff_date, loaded_at)
VALUES (:'fecha', localtimestamp)
ON CONFLICT (cutoff_date) DO UPDATE SET loaded_at = EXCLUDED.loaded_at
RETURNING id AS cutoff_id \gset

-- Recarga de la misma fecha: se borran los hechos anteriores de ESE corte.
DELETE FROM indicators.letter_type   WHERE cutoff_id = :cutoff_id;
DELETE FROM indicators.letter        WHERE cutoff_id = :cutoff_id;
DELETE FROM indicators.not_writing   WHERE cutoff_id = :cutoff_id;
DELETE FROM indicators.update_review WHERE cutoff_id = :cutoff_id;
DELETE FROM indicators.gift          WHERE cutoff_id = :cutoff_id;
DELETE FROM indicators.source_file   WHERE cutoff_id = :cutoff_id;

-- ── 3. org: estructura del equipo según la Lista ────────────────────────────
INSERT INTO org.role (code, name) VALUES
  ('MANAGER_PF', 'Manager PF'), ('PF', 'PF'), ('SDS', 'SDS Associate')
ON CONFLICT (code) DO NOTHING;

INSERT INTO org.staff_member (full_name)
SELECT DISTINCT v.full_name
FROM stg_lista l
CROSS JOIN LATERAL (VALUES (l.manager_pf), (l.pf), (l.sds)) AS v (full_name)
WHERE v.full_name IS NOT NULL
ON CONFLICT (full_name) DO NOTHING;

INSERT INTO org.staff_role (staff_id, role_code)
SELECT DISTINCT s.id, v.role_code
FROM stg_lista l
CROSS JOIN LATERAL (VALUES (l.manager_pf, 'MANAGER_PF'), (l.pf, 'PF'), (l.sds, 'SDS')) AS v (full_name, role_code)
JOIN org.staff_member s ON s.full_name = v.full_name
ON CONFLICT DO NOTHING;

INSERT INTO org.zone (name)
SELECT DISTINCT zona FROM stg_lista WHERE zona IS NOT NULL
ON CONFLICT (name) DO NOTHING;

INSERT INTO org.zone_sds (zone, sds_id)
SELECT DISTINCT l.zona, s.id
FROM stg_lista l JOIN org.staff_member s ON s.full_name = l.sds
WHERE l.zona IS NOT NULL
ON CONFLICT DO NOTHING;

-- Un PF tiene una sola asignación: si la Lista trajera varias, gana la más frecuente.
INSERT INTO org.pf_assignment (pf_id, manager_id, zone, sds_id)
SELECT DISTINCT ON (p.id) p.id, m.id, l.zona, s.id
FROM stg_lista l
JOIN org.staff_member p ON p.full_name = l.pf
JOIN org.staff_member m ON m.full_name = l.manager_pf
JOIN org.staff_member s ON s.full_name = l.sds
WHERE l.zona IS NOT NULL
GROUP BY p.id, m.id, l.zona, s.id
ORDER BY p.id, count(*) DESC
ON CONFLICT (pf_id) DO UPDATE
SET manager_id = EXCLUDED.manager_id, zone = EXCLUDED.zone, sds_id = EXCLUDED.sds_id;

INSERT INTO org.fcp (code, pf_id)
SELECT DISTINCT ON (l.fcp) l.fcp, a.pf_id
FROM stg_lista l
JOIN org.staff_member p ON p.full_name = l.pf
JOIN org.pf_assignment a ON a.pf_id = p.id
WHERE l.fcp IS NOT NULL
ORDER BY l.fcp
ON CONFLICT (code) DO UPDATE SET pf_id = EXCLUDED.pf_id;

UPDATE resumen
SET loaded = (SELECT count(*) FROM stg_lista l WHERE EXISTS (SELECT 1 FROM org.fcp f WHERE f.code = l.fcp))
WHERE source = 'lista';

-- ── 4. Participantes (su FCP tiene que existir en org) ──────────────────────
INSERT INTO indicators.participant (id, fcp_code)
SELECT DISTINCT ON (x.participant_id) x.participant_id, x.fcp
FROM (
  SELECT participant_id, fcp FROM stg_no_escriben
  UNION ALL SELECT participant_id, fcp FROM stg_cartas
  UNION ALL SELECT participant_id, fcp FROM stg_actualizaciones
  UNION ALL SELECT participant_id, fcp FROM stg_regalos
) x
WHERE x.participant_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM org.fcp f WHERE f.code = x.fcp)
ORDER BY x.participant_id
ON CONFLICT (id) DO UPDATE SET fcp_code = EXCLUDED.fcp_code;

-- ── 5. Hechos del corte ─────────────────────────────────────────────────────
WITH ins AS (
  INSERT INTO indicators.not_writing (cutoff_id, participant_id, writing_status, months_without_writing,
                                      pending_relational_comm, pending_intro_comm)
  SELECT :cutoff_id, participant_id, writing_status, months_without_writing,
         pending_relational_comm, pending_intro_comm
  FROM stg_no_escriben n
  WHERE EXISTS (SELECT 1 FROM indicators.participant p WHERE p.id = n.participant_id)
  ON CONFLICT DO NOTHING
  RETURNING 1
)
UPDATE resumen SET loaded = (SELECT count(*) FROM ins) WHERE source = 'no_escriben';

WITH ins AS (
  INSERT INTO indicators.letter (cutoff_id, letter_id, participant_id, category, status, ibl_status,
                                 print_allowed_on, printed_on, returned_on, received_on, due_on)
  SELECT :cutoff_id, letter_id, participant_id, category, status, ibl_status,
         print_allowed_on, printed_on, returned_on, received_on, due_on
  FROM stg_cartas c
  WHERE c.letter_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM indicators.participant p WHERE p.id = c.participant_id)
  ON CONFLICT DO NOTHING
  RETURNING category
)
UPDATE resumen r
SET loaded = x.n
FROM (SELECT category, count(*) AS n FROM ins GROUP BY category) x
WHERE r.source = CASE x.category WHEN 'presentacion' THEN 'presentacion' ELSE 'relacionales' END;

-- "Tipo de Comunicación" puede traer varios tipos separados por ';'.
INSERT INTO indicators.letter_type (cutoff_id, letter_id, type)
SELECT DISTINCT :cutoff_id, c.letter_id, trim(t.type)
FROM stg_cartas c
CROSS JOIN LATERAL string_to_table(c.types, ';') AS t (type)
JOIN indicators.letter l ON l.cutoff_id = :cutoff_id AND l.letter_id = c.letter_id
WHERE trim(t.type) <> '';

WITH ins AS (
  INSERT INTO indicators.update_review (cutoff_id, participant_id, sponsorship_status, age,
                                        last_review_on, last_photo_on, review_status)
  SELECT :cutoff_id, participant_id, sponsorship_status, age, last_review_on, last_photo_on, review_status
  FROM stg_actualizaciones u
  WHERE EXISTS (SELECT 1 FROM indicators.participant p WHERE p.id = u.participant_id)
  ON CONFLICT DO NOTHING
  RETURNING 1
)
UPDATE resumen SET loaded = (SELECT count(*) FROM ins) WHERE source = 'actualizaciones';

-- El Excel trae "Días Abierto"; opened_on = fecha de corte - días abierto.
WITH ins AS (
  INSERT INTO indicators.gift (cutoff_id, gift_id, fcp_code, participant_id, record_type, gift_type,
                               sub_type, status, opened_on, amount)
  SELECT :cutoff_id, gift_id, fcp, participant_id, record_type, gift_type, sub_type, status,
         :'fecha'::date - days_open, amount
  FROM stg_regalos g
  WHERE g.gift_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM org.fcp f WHERE f.code = g.fcp)
    AND (g.participant_id IS NULL
         OR EXISTS (SELECT 1 FROM indicators.participant p WHERE p.id = g.participant_id))
  ON CONFLICT DO NOTHING
  RETURNING 1
)
UPDATE resumen SET loaded = (SELECT count(*) FROM ins) WHERE source = 'regalos';

-- ── 6. Archivos de origen del corte ─────────────────────────────────────────
INSERT INTO indicators.source_file (cutoff_id, source, file_name, rows_loaded, rows_rejected)
SELECT :cutoff_id, source, :'archivo' || ' [' || sheet || ']', loaded, staged - loaded
FROM resumen;

COMMIT;

-- ── 7. Resumen ──────────────────────────────────────────────────────────────
\echo ''
\echo '== Archivos de origen del corte =='
SELECT source AS origen, rows_loaded AS cargadas, rows_rejected AS rechazadas
FROM indicators.source_file WHERE cutoff_id = :cutoff_id ORDER BY source;

\echo '== Fuera de zona segun indicator_rule (estados Atraso y Atraso Excesivo) =='
WITH umbral AS (
  SELECT indicator, min(min_value) AS desde
  FROM indicators.indicator_rule WHERE state IN ('Atraso', 'Atraso Excesivo')
  GROUP BY indicator
), conteo AS (
  SELECT 'no_escriben' AS indicador, count(*) FILTER (
           WHERE months_without_writing >= (SELECT desde FROM umbral WHERE indicator = 'no_escriben')) AS n
  FROM indicators.not_writing WHERE cutoff_id = :cutoff_id
  UNION ALL
  SELECT CASE category WHEN 'presentacion' THEN 'presentacion' ELSE 'relacionales' END, count(*) FILTER (
           WHERE :'fecha'::date - due_on >= (SELECT desde FROM umbral WHERE indicator =
             CASE category WHEN 'presentacion' THEN 'presentacion' ELSE 'relacionales' END))
  FROM indicators.letter WHERE cutoff_id = :cutoff_id GROUP BY category
  UNION ALL
  SELECT 'actualizaciones', count(*) FILTER (
           WHERE extract(year FROM age(:'fecha'::date, last_review_on)) * 12
               + extract(month FROM age(:'fecha'::date, last_review_on))
               >= (SELECT desde FROM umbral WHERE indicator = 'actualizaciones'))
  FROM indicators.update_review WHERE cutoff_id = :cutoff_id
  UNION ALL
  SELECT 'regalos', count(*) FILTER (
           WHERE :'fecha'::date - opened_on >= (SELECT desde FROM umbral WHERE indicator = 'regalos'))
  FROM indicators.gift WHERE cutoff_id = :cutoff_id
)
SELECT indicador, n AS fuera_de_zona FROM conteo
UNION ALL SELECT 'TOTAL', sum(n) FROM conteo;

\echo '== Control de codificacion (tildes deben ser > 0; danados debe ser 0) =='
SELECT count(*) FILTER (WHERE t ~ ('[' || chr(225) || chr(233) || chr(237) || chr(243) || chr(250) || chr(241) || ']')) AS con_tildes,
       count(*) FILTER (WHERE position(chr(195) IN t) > 0 OR position(chr(65533) IN t) > 0) AS danados
FROM (
  SELECT status AS t FROM indicators.letter WHERE cutoff_id = :cutoff_id
  UNION ALL SELECT ibl_status FROM indicators.letter WHERE cutoff_id = :cutoff_id
  UNION ALL SELECT type FROM indicators.letter_type WHERE cutoff_id = :cutoff_id
  UNION ALL SELECT review_status FROM indicators.update_review WHERE cutoff_id = :cutoff_id
  UNION ALL SELECT writing_status FROM indicators.not_writing WHERE cutoff_id = :cutoff_id
  UNION ALL SELECT status FROM indicators.gift WHERE cutoff_id = :cutoff_id
  UNION ALL SELECT full_name FROM org.staff_member
) x;
