/**
 * Copias en conflicto (T051, FR-063): explica en palabras simples cada archivo que no debería estar en
 * la carpeta compartida, para Configuración → Diagnóstico. Función pura: recibe rutas relativas a
 * `Indicadores-datos` (con `/`), como las arma `findConflictCopies` en el main.
 */

export type ConflictKind = 'config' | 'events' | 'report' | 'manifest' | 'other'

export type ConflictInfo = {
  path: string
  kind: ConflictKind
  /** Qué es, en una frase corta. */
  what: string
  /** Qué hacer con la copia. */
  action: string
}

const TEXTS: Record<ConflictKind, { what: string; action: string }> = {
  config: {
    what: 'Copia de la configuración (plantillas, usuarios o reglas).',
    action:
      'La app usa el original. Si en la copia había un cambio que falta, un admin lo vuelve a hacer en Configuración. Después se puede borrar la copia.'
  },
  events: {
    what: 'Copia del registro de avisos, contactos y notas de una persona.',
    action: 'La app ya leyó sus eventos, sin duplicarlos: no se perdió nada. Se puede borrar.'
  },
  report: {
    what: 'Copia de un reporte publicado.',
    action: 'La app usa el original. Se puede borrar.'
  },
  manifest: {
    what: 'Copia del archivo principal del espacio de datos.',
    action: 'La app usa el original. Se puede borrar.'
  },
  other: {
    what: 'Archivo que la app no reconoce.',
    action: 'La app lo ignora. Revisa si alguien lo dejó ahí por error.'
  }
}

export function conflictKind(path: string): ConflictKind {
  // Solo las copias de los archivos que la app conoce; cualquier otra cosa es "otro" (y no se promete nada).
  if (/^config\/(settings|users|templates).+\.json$/.test(path)) return 'config'
  // Mismo patrón que lee `readAllEvents` en el main: `AAAA-MM<algo>.jsonl` dentro de la carpeta de una persona.
  if (/^events\/[^/]+\/\d{4}-\d{2}.+\.jsonl$/.test(path)) return 'events'
  if (path.startsWith('reports/')) return 'report'
  if (/^manifest.+\.json$/.test(path)) return 'manifest'
  return 'other'
}

export function describeConflicts(paths: readonly string[]): ConflictInfo[] {
  return paths.map((path) => {
    const kind = conflictKind(path)
    return { path, kind, ...TEXTS[kind] }
  })
}
