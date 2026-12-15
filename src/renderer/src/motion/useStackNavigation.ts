import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * Navegación de la pila (T041, plan §9.6): rueda (un paso por muesca, mínimo 120 ms entre pasos),
 * ← → del teclado, deslizar en pantallas táctiles y las flechas de la pantalla.
 * Las transiciones son CSS: si se sigue avanzando, la pila cambia de rumbo sin saltos.
 */

const MIN_STEP_MS = 120
const SWIPE_PX = 40

type Options = {
  container: RefObject<HTMLElement | null>
  count: number
  index: number
  onIndex: (i: number) => void
  onOpen: () => void
  /** Apagada mientras el Foco está abierto (las flechas cambian de FCP allí). */
  enabled: boolean
}

export function useStackNavigation(opts: Options): { next: () => void; prev: () => void } {
  const latest = useRef(opts)
  // Los manejadores leen siempre las opciones más recientes (se actualizan después del render).
  useLayoutEffect(() => {
    latest.current = opts
  })
  const lastStep = useRef(0)

  const step = useCallback((delta: number): void => {
    const { count, index, onIndex } = latest.current
    const now = performance.now()
    if (now - lastStep.current < MIN_STEP_MS || count === 0) return
    lastStep.current = now
    const next = Math.min(count - 1, Math.max(0, index + delta))
    if (next !== index) onIndex(next)
  }, [])

  useEffect(() => {
    const el = opts.container.current
    if (!el) return

    const onWheel = (e: WheelEvent): void => {
      if (!latest.current.enabled || Math.abs(e.deltaY) < 4) return
      e.preventDefault()
      step(Math.sign(e.deltaY))
    }

    let startX: number | null = null
    const onPointerDown = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse') startX = e.clientX
    }
    const onPointerUp = (e: PointerEvent): void => {
      if (startX === null || !latest.current.enabled) return
      const dx = e.clientX - startX
      startX = null
      if (Math.abs(dx) > SWIPE_PX) step(dx < 0 ? 1 : -1)
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointerup', onPointerUp)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointerup', onPointerUp)
    }
  }, [opts.container, step])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!latest.current.enabled || e.defaultPrevented) return
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      if (target?.closest('[role="radiogroup"], [role="dialog"], dialog, [role="menu"]')) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1)
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1)
      else if (e.key === 'Home') latest.current.onIndex(0)
      else if (e.key === 'End') latest.current.onIndex(Math.max(0, latest.current.count - 1))
      else if (e.key === 'Enter' && target?.getAttribute('role') === 'listbox')
        latest.current.onOpen()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step])

  return { next: () => step(1), prev: () => step(-1) }
}
