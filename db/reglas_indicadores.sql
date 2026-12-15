-- ============================================================================
-- Reglas de los indicadores (tabla indicators.indicator_rule).
-- Umbrales del Reporte_Indicadores: son los rangos que el propio Excel usa en su
-- columna "Indicador" (verificados con el reporte del 14-dic-2026) y coinciden con
-- las reglas de zona de la app. max_value NULL = sin tope.
--
-- Fuera de zona = estados 'Atraso' y 'Atraso Excesivo'.
-- Uso: psql -U postgres -h localhost -W -d avisos_sds -f db\reglas_indicadores.sql
-- Se puede correr varias veces: actualiza los valores.
-- ============================================================================
\set ON_ERROR_STOP on

INSERT INTO indicators.indicator_rule (indicator, state, metric, min_value, max_value) VALUES
  ('no_escriben',     'Por vencer',      'meses_sin_escribir',   7,    7),
  ('no_escriben',     'Atraso',          'meses_sin_escribir',   8,    NULL),
  ('presentacion',    'Por vencer',      'dias_atraso',          NULL, 0),
  ('presentacion',    'Atraso',          'dias_atraso',          1,    NULL),
  ('relacionales',    'Por vencer',      'dias_atraso',          NULL, 0),
  ('relacionales',    'Atraso',          'dias_atraso',          1,    NULL),
  ('actualizaciones', 'Por vencer',      'meses_desde_revision', 16,   18),
  ('actualizaciones', 'Atraso',          'meses_desde_revision', 19,   23),
  ('actualizaciones', 'Atraso Excesivo', 'meses_desde_revision', 24,   NULL),
  ('regalos',         'Por vencer',      'dias_abierto',         30,   74),
  ('regalos',         'Atraso',          'dias_abierto',         75,   NULL)
ON CONFLICT (indicator, state) DO UPDATE
SET metric = EXCLUDED.metric, min_value = EXCLUDED.min_value, max_value = EXCLUDED.max_value;
