/**
 * Expansión circular (plan §9.4, T039): una capa negra crece en círculo desde el centro de la
 * burbuja hasta la esquina más lejana de la ventana (Web Animations API sobre `clip-path`).
 * Con "Reducir efectos" es un fundido de 150 ms.
 * Devuelve una función para retirar la capa cuando la pantalla nueva ya está montada debajo.
 */

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function cssMs(name: string, fallback: number): number {
  const n = parseFloat(cssVar(name))
  return Number.isFinite(n) ? n : fallback
}

export function reducedEffects(): boolean {
  return (
    document.documentElement.dataset['reduceEffects'] === 'true' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export async function circularReveal(from: DOMRect): Promise<() => void> {
  const cx = from.left + from.width / 2
  const cy = from.top + from.height / 2
  const startRadius = Math.min(from.width, from.height) / 2
  const endRadius = Math.hypot(
    Math.max(cx, window.innerWidth - cx),
    Math.max(cy, window.innerHeight - cy)
  )

  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  Object.assign(layer.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '50',
    background: 'var(--bg-0)',
    pointerEvents: 'none'
  })
  document.body.appendChild(layer)

  const animation = reducedEffects()
    ? layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, fill: 'forwards' })
    : layer.animate(
        [
          { clipPath: `circle(${startRadius}px at ${cx}px ${cy}px)` },
          { clipPath: `circle(${endRadius}px at ${cx}px ${cy}px)` }
        ],
        {
          duration: cssMs('--dur-reveal', 800),
          easing: cssVar('--ease-out-expo') || 'ease-out',
          fill: 'forwards'
        }
      )
  await animation.finished

  return () => {
    void layer
      .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' })
      .finished.then(() => layer.remove())
  }
}
