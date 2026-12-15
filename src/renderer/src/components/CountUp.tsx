import { useEffect, useState } from 'react'
import { formatNumber } from '@renderer/lib/format'
import { reducedEffects } from '@renderer/motion/circularReveal'

/** Número que sube de 0 a su valor (plan §9.8, §9.12): arranque rápido y frenado suave. */
type Props = { value: number; delayMs?: number; durationMs?: number }

export function CountUp({ value, delayMs = 0, durationMs = 600 }: Props): React.JSX.Element {
  const reduced = reducedEffects()
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (reduced) return
    let frame = 0
    const start = performance.now() + delayMs
    const tick = (now: number): void => {
      const t = Math.min(1, Math.max(0, (now - start) / durationMs))
      const eased = 1 - Math.pow(2, -10 * t) // ease-out-expo
      setShown(Math.round(value * (t === 1 ? 1 : eased)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, delayMs, durationMs, reduced])

  // Con "Reducir efectos" se muestra el valor final directamente.
  return <>{formatNumber(reduced ? value : shown)}</>
}
