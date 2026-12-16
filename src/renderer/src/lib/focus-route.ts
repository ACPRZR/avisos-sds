/**
 * Rutas del Foco (FR-030): el Foco se abre ENCIMA de la pantalla desde donde se abrió.
 * Casos urgentes (Pila) usa `/foco/:codigo`; las demás, `/<pantalla>/foco/:codigo`.
 */

/** Pantallas con su propio Foco hijo (además de la Pila, que es `''`). */
const HOSTS = ['fcps', 'avance', 'avisos'] as const

/** Base de la pantalla actual: '' (Pila), '/fcps', '/avance' o '/avisos'. */
export function focusBase(pathname: string): string {
  const segment = pathname.split('/')[1] ?? ''
  return (HOSTS as readonly string[]).includes(segment) ? `/${segment}` : ''
}

/** Ruta del Foco de una FCP sobre la pantalla actual. */
export function focusHref(pathname: string, code: string): string {
  return `${focusBase(pathname)}/foco/${code}`
}

export function isFocusPath(pathname: string): boolean {
  return /(^|\/)foco\//.test(pathname)
}

/** Texto del botón para cerrar el Foco, según la pantalla de atrás. */
export function backLabel(pathname: string): string {
  switch (focusBase(pathname)) {
    case '/fcps':
      return 'Volver a FCP'
    case '/avance':
      return 'Volver a Avance'
    case '/avisos':
      return 'Volver a Avisos'
    default:
      return 'Volver a casos urgentes'
  }
}
