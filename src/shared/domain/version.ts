/** Comparación de versiones `MAYOR.MENOR.PARCHE` (T026). Ignora sufijos como `-beta`. */

function parts(v: string): number[] {
  return v
    .split('-')[0]
    .split('.')
    .map((p) => Number.parseInt(p, 10) || 0)
}

/** Negativo si a < b, 0 si son iguales, positivo si a > b. */
export function compareVersions(a: string, b: string): number {
  const pa = parts(a)
  const pb = parts(b)
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/** ¿La app es más antigua que la mínima que pide el espacio de datos? → solo lectura. */
export function isBelowMinVersion(appVersion: string, minAppVersion: string): boolean {
  return compareVersions(appVersion, minAppVersion) < 0
}
