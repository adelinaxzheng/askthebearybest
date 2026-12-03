import { useEffect, useRef, useState } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

/** True when the person asked their system for less motion. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(QUERY).matches)
  useEffect(() => {
    const mq = window.matchMedia?.(QUERY)
    if (!mq) return
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/**
 * Count a displayed number toward `target` instead of jumping. `getDelay` says how many
 * milliseconds to wait before starting (so the number can rise as the fish arrives).
 */
export function useCountUp(target: number, getDelay: () => number, reduced: boolean): number {
  const [shown, setShown] = useState(target)
  const shownRef = useRef(target)
  const delayRef = useRef(getDelay)
  useEffect(() => {
    delayRef.current = getDelay
  })
  useEffect(() => {
    if (reduced || Math.abs(shownRef.current - target) < 1e-9) {
      shownRef.current = target
      setShown(target)
      return
    }
    const from = shownRef.current
    const startAt = performance.now() + delayRef.current()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - startAt) / 800))
      const value = from + (target - from) * (1 - Math.pow(1 - p, 3))
      shownRef.current = value
      setShown(value)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, reduced])
  return shown
}
