/** Normalización de texto (T013). */

/** Minúsculas, sin tildes y sin espacios extra. Para comparar encabezados y buscar. */
export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Convierte un usuario de Windows o nombre de PC en un nombre de carpeta seguro:
 * solo `[a-z0-9._-]`, sin punto ni guion al inicio o al final (Windows no acepta un punto final).
 */
export function toSafeName(s: string, fallback = 'desconocido'): string {
  const safe = normalizeText(s)
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 64)
    .replace(/[.-]+$/g, '')
  return safe || fallback
}
