import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { pantryOf, type Totals } from '../lib/bear'
import { fmt } from '../lib/format'
import { usePrefersReducedMotion } from '../lib/useMotion'
import { useStore } from '../store/useStore'
import { FoodPopContext, type FoodPopApi } from './foodPopContext'
import { BerryIcon, FishIcon } from './icons'

interface Pop {
  id: number
  fish: number
  berries: number
}

const round = (n: number) => Math.round(n * 10) / 10

function PopChip({ pop, onDone }: { pop: Pop; onDone: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const anim = el.animate(
      reduced
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
        : [
            { transform: 'translateY(24px) scale(0.7)', opacity: 0, offset: 0 },
            { transform: 'translateY(0) scale(1.12)', opacity: 1, offset: 0.14 },
            { transform: 'translateY(-14px) scale(1)', opacity: 1, offset: 0.65 },
            { transform: 'translateY(-64px) scale(0.95)', opacity: 0, offset: 1 },
          ],
      { duration: reduced ? 1600 : 2000, easing: 'ease-out', fill: 'both' },
    )
    anim.onfinish = () => onDone(pop.id)
    return () => anim.cancel()
    // each pop plays once, when it mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const parts = [
    pop.berries > 0 && { key: 'b', icon: <BerryIcon className="h-5 w-5 text-river" />, text: `${fmt(pop.berries)} ${pop.berries === 1 ? 'berry' : 'berries'}` },
    pop.fish > 0 && { key: 'f', icon: <FishIcon className="h-5 w-5 text-fish" />, text: `${fmt(pop.fish)} fish` },
  ].filter(Boolean) as { key: string; icon: ReactNode; text: string }[]
  return (
    <div ref={ref} className="flex items-center gap-3 rounded-full bg-white px-4 py-2 text-lg font-extrabold text-bark shadow-lg ring-1 ring-sand" style={{ opacity: 0 }}>
      {parts.map((p) => (
        <span key={p.key} className="flex items-center gap-1.5">
          +{p.icon}
          {p.text}
        </span>
      ))}
    </div>
  )
}

/**
 * Shows a small "+1 berry" / "+2 fish" chip after something you did earns food. A page calls
 * `announce(expected)` just before posting; once the pantry really grows, the chip shows the smaller of
 * what was expected and what actually arrived (so nothing shows if the server gave nothing).
 */
export function FoodPopProvider({ children }: { children: ReactNode }) {
  const { state, me } = useStore()
  const pantry = state.feeding && me.role === 'student' ? pantryOf(state.ledger, state.fed, me.id) : null
  const latest = useRef<Totals | null>(pantry)
  const pending = useRef<{ before: Totals; expected: Totals; timer: number } | null>(null)
  const nextId = useRef(0)
  const [pops, setPops] = useState<Pop[]>([])

  const announce = useCallback((expected: Totals) => {
    if (!latest.current || (expected.fish <= 0 && expected.berries <= 0)) return
    if (pending.current) window.clearTimeout(pending.current.timer)
    const timer = window.setTimeout(() => (pending.current = null), 8000) // nothing arrived: forget it
    pending.current = { before: latest.current, expected, timer }
  }, [])

  const fish = pantry?.fish ?? 0
  const berries = pantry?.berries ?? 0
  useEffect(() => {
    latest.current = pantry
    const p = pending.current
    if (!p) return
    const gainedFish = round(Math.min(p.expected.fish, Math.max(0, fish - p.before.fish)))
    const gainedBerries = round(Math.min(p.expected.berries, Math.max(0, berries - p.before.berries)))
    if (gainedFish <= 0 && gainedBerries <= 0) return
    window.clearTimeout(p.timer)
    pending.current = null
    setPops((list) => [...list, { id: nextId.current++, fish: gainedFish, berries: gainedBerries }])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fish, berries])

  const api = useMemo<FoodPopApi>(() => ({ announce }), [announce])
  return (
    <FoodPopContext.Provider value={api}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2">
        {pops.map((p) => (
          <PopChip key={p.id} pop={p} onDone={(id) => setPops((list) => list.filter((x) => x.id !== id))} />
        ))}
      </div>
    </FoodPopContext.Provider>
  )
}
