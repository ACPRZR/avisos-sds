/**
 * Entrada desde la burbuja de bienvenida a la pantalla negra (plan §9.4, T039).
 *
 * - Fluida: anima solo `transform` y `opacity` de UNA capa, que mueve el compositor sin repintar.
 *   (Antes era `clip-path`, que repintaba la ventana completa en cada cuadro.)
 * - Centrada: nace en la burbuja y termina como una elipse con la forma de la ventana, que pasa por
 *   las cuatro esquinas: llega a todos los bordes a la vez. (Un círculo en una ventana ancha tocaba
 *   arriba y abajo enseguida y luego "se abría" hacia los costados.)
 * - Orgánica: la burbuja se aprieta primero (--dur-press), la tinta nace desde su centro con el borde
 *   difuso y frena despacio (--ease-bloom).
 * Con "Reducir efectos" es un fundido de 150 ms.
 * Devuelve una función que retira la capa cuando la pantalla nueva ya se pintó debajo.
 */

/** La tinta es sólida hasta este porcentaje del radio; el resto es el borde difuso. */
const SOLID = 0.86
/** Nace dentro de la burbuja, a esta fracción de su radio. */
const BIRTH = 0.55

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
  const vw = window.innerWidth
  const vh = window.innerHeight
  const cx = from.left + from.width / 2
  const cy = from.top + from.height / 2
  // Elipse por las 4 esquinas: semiejes (vw/2)·√2 y (vh/2)·√2, agrandados para que el borde
  // difuso quede fuera de la ventana al terminar.
  const rx = ((vw / 2) * Math.SQRT2) / SOLID
  const ry = ((vh / 2) * Math.SQRT2) / SOLID
  const r = Math.max(rx, ry)
  const startScale = ((Math.min(from.width, from.height) / 2) * BIRTH) / r
  const endScale = `scale(${rx / r}, ${ry / r})`

  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  Object.assign(layer.style, {
    position: 'fixed',
    left: `${vw / 2 - r}px`,
    top: `${vh / 2 - r}px`,
    width: `${2 * r}px`,
    height: `${2 * r}px`,
    zIndex: '50',
    pointerEvents: 'none',
    borderRadius: '50%',
    background: `radial-gradient(closest-side, var(--bg-0) ${SOLID * 100}%, transparent)`,
    contain: 'strict',
    willChange: 'transform, opacity'
  })
  document.body.appendChild(layer)

  let animation: Animation
  if (reducedEffects()) {
    layer.style.transform = endScale
    animation = layer.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 150,
      fill: 'forwards'
    })
  } else {
    animation = layer.animate(
      [
        {
          transform: `translate(${cx - vw / 2}px, ${cy - vh / 2}px) scale(${startScale})`,
          opacity: 0.5
        },
        { opacity: 1, offset: 0.2 },
        { transform: `translate(0px, 0px) ${endScale}`, opacity: 1 }
      ],
      {
        duration: cssMs('--dur-reveal', 950),
        delay: cssMs('--dur-press', 110),
        easing: cssVar('--ease-bloom') || 'ease-in-out',
        fill: 'both'
      }
    )
  }
  await animation.finished

  return () => {
    // Dos cuadros de espera: la pantalla nueva se pinta debajo de la capa antes del fundido,
    // así su primer render (el más pesado) nunca se ve trabado.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        void layer
          .animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: cssMs('--dur-ui', 200) + 60,
            easing: 'ease-out',
            fill: 'forwards'
          })
          .finished.then(() => layer.remove())
      })
    )
  }
}
