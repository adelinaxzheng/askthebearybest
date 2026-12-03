import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { OWL_NAMES, TIER_NAMES, bearTier } from '../lib/bear'
import { fmt } from '../lib/format'
import type { FeedWhat } from '../lib/rules'
import { owlProgress, userById, userStats } from '../lib/selectors'
import type { User } from '../lib/types'
import { useCountUp, usePrefersReducedMotion } from '../lib/useMotion'
import { useStore } from '../store/useStore'
import { BearImage } from './BearImage'
import { BerryIcon, FishIcon } from './icons'
import { OwlImage } from './OwlImage'

interface Flight {
  id: number
  kind: 'fish' | 'berry'
  x: number
  y: number
  dx: number
  dy: number
  delay: number
}

/** One piece of food flying from the pantry to the bear's mouth. */
function Flier({ flight, onDone }: { flight: Flight; onDone: (id: number) => void }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const { dx, dy, delay, id } = flight
    const anim = el.animate(
      [
        { transform: 'translate(0, 0) scale(0.8) rotate(0deg)', opacity: 0, offset: 0 },
        { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1, offset: 0.08 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) scale(1.3) rotate(-14deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.45) rotate(18deg)`, opacity: 0.15, offset: 1 },
      ],
      { duration: 750, delay, easing: 'cubic-bezier(.4, .1, .5, 1)', fill: 'both' },
    )
    anim.onfinish = () => onDone(id)
    return () => anim.cancel()
    // each flight animates once, when it mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <span ref={ref} aria-hidden="true" className="pointer-events-none absolute z-10 opacity-0" style={{ left: flight.x - 12, top: flight.y - 12 }}>
      {flight.kind === 'fish' ? <FishIcon className="h-6 w-6 text-fish" /> : <BerryIcon className="h-6 w-6 text-river" />}
    </span>
  )
}

function StudentCard({ user, big, feedable }: { user: User; big: boolean; feedable: boolean }) {
  const { state, me, base, feed } = useStore()
  const reduced = usePrefersReducedMotion()
  const stats = userStats(state, user.id, me)
  const thresholds = state.settings.bearTierThresholdsLbs
  const canFeed = feedable && state.feeding

  // Food that is on its way to the bear no longer counts as pantry, so the number drops at once.
  const [spent, setSpent] = useState({ fish: 0, berries: 0 })
  const pantry = {
    fish: Math.max(0, stats.pantry.fish - spent.fish),
    berries: Math.max(0, stats.pantry.berries - spent.berries),
  }

  // The weight (and with it the bear's size and the progress bar) counts up as the food lands.
  const landAt = useRef(0)
  const weight = useCountUp(stats.weight, () => Math.max(0, landAt.current - performance.now()), reduced)
  const tier = bearTier(weight, thresholds)
  const next = thresholds[tier]
  const prev = tier > 0 ? thresholds[tier - 1] : 0
  const pct = next === undefined ? 100 : Math.min(100, Math.max(0, ((weight - prev) / (next - prev)) * 100))

  const stageRef = useRef<HTMLDivElement>(null)
  const bearRef = useRef<HTMLDivElement>(null)
  const fishChip = useRef<HTMLSpanElement>(null)
  const berryChip = useRef<HTMLSpanElement>(null)
  const nextId = useRef(0)
  const airborne = useRef(0)
  const [flights, setFlights] = useState<Flight[]>([])

  const chomp = () => {
    if (reduced) return
    bearRef.current?.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(0.92, 1.07)' }, { transform: 'scale(1.07, 0.94)' }, { transform: 'scale(1)' }],
      { duration: 450, easing: 'ease-out' },
    )
  }

  // A little pop when the bear moves up a size.
  const lastTier = useRef(tier)
  useEffect(() => {
    if (tier > lastTier.current && !reduced) {
      bearRef.current?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.16) rotate(-3deg)' }, { transform: 'scale(1)' }],
        { duration: 600, easing: 'cubic-bezier(.3, 1.6, .5, 1)' },
      )
    }
    lastTier.current = tier
  }, [tier, reduced])

  /** Send icons from the pantry counters to the bear (at most ten, however much is being fed). */
  const launch = (fish: number, berries: number) => {
    const stage = stageRef.current
    const bear = bearRef.current
    if (reduced || !stage || !bear) return
    const s = stage.getBoundingClientRect()
    const b = bear.getBoundingClientRect()
    const target = { x: b.left - s.left + b.width * 0.62, y: b.top - s.top + b.height * 0.38 }
    const fishCount = Math.min(Math.ceil(fish), 6)
    const berryCount = Math.min(Math.ceil(berries), 4)
    const made: Flight[] = []
    const add = (kind: 'fish' | 'berry', count: number, chip: HTMLElement | null) => {
      if (!chip || count <= 0) return
      const c = chip.getBoundingClientRect()
      const x = c.left - s.left + c.width / 2
      const y = c.top - s.top + c.height / 2
      for (let i = 0; i < count; i++) {
        made.push({ id: nextId.current++, kind, x, y, dx: target.x - x, dy: target.y - y, delay: made.length * 90 })
      }
    }
    add('fish', fishCount, fishChip.current)
    add('berry', berryCount, berryChip.current)
    if (made.length === 0) return
    airborne.current += made.length
    landAt.current = performance.now() + (made.length - 1) * 90 + 750
    setFlights((f) => [...f, ...made])
  }

  const landed = (id: number) => {
    setFlights((f) => f.filter((x) => x.id !== id))
    airborne.current -= 1
    if (airborne.current <= 0) {
      airborne.current = 0
      chomp()
    }
  }

  const doFeed = async (what: FeedWhat) => {
    const fish = what === 'fish' ? 1 : what === 'all' ? pantry.fish : 0
    const berries = what === 'berry' ? 1 : what === 'all' ? pantry.berries : 0
    if (fish <= 0 && berries <= 0) return
    setSpent((s) => ({ fish: s.fish + fish, berries: s.berries + berries }))
    launch(fish, berries)
    await feed(what)
    setSpent((s) => ({ fish: Math.max(0, s.fish - fish), berries: Math.max(0, s.berries - berries) }))
  }

  const button = 'rounded-full px-3 py-1.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40'
  const empty = pantry.fish < 1e-9 && pantry.berries < 1e-9

  return (
    <div ref={stageRef} className="relative rounded-2xl border border-sand bg-white p-4 shadow-sm">
      <div className="flex justify-center rounded-xl bg-gradient-to-b from-sky-100 to-emerald-100 pt-3">
        <div ref={bearRef} style={{ transformOrigin: '50% 90%' }}>
          <BearImage tier={tier} size={big ? 220 : 150} />
        </div>
      </div>
      <div className="mt-3 text-center">
        <Link to={`${base}/u/${user.id}`} className="text-lg font-extrabold text-bark hover:underline">
          {user.bearName}
        </Link>
        <p className="text-sm text-bark/70">
          {user.name}'s bear · {TIER_NAMES[tier]}
        </p>
        <p className="mt-1 text-2xl font-extrabold tabular-nums">{fmt(Math.round(weight))} lbs</p>
      </div>
      <div className="mt-2" title={next === undefined ? 'Max tier' : `${fmt(Math.ceil(next - weight))} lbs to next tier`}>
        <div className="h-2 overflow-hidden rounded-full bg-sand">
          <div className="h-full rounded-full bg-moss" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-center text-xs text-bark/60">
          {next === undefined ? 'Fattest tier reached!' : `${fmt(Math.ceil(next - weight))} lbs to next tier`}
        </p>
      </div>
      <div className="mt-3 flex justify-center gap-4 text-sm font-semibold">
        <span className="flex items-center gap-1 text-fish"><FishIcon /> {fmt(stats.fish)} fish{state.feeding ? ' fed' : ''}</span>
        <span className="flex items-center gap-1 text-river"><BerryIcon /> {fmt(stats.berries)} berries{state.feeding ? ' fed' : ''}</span>
      </div>

      {canFeed && (
        <div className="mt-4 rounded-xl bg-cream p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-bark/60">Your pantry</p>
          <div className="mt-2 flex gap-5 text-lg font-extrabold tabular-nums" aria-live="polite">
            <span ref={fishChip} className="flex items-center gap-1.5 text-fish" aria-label={`${fmt(pantry.fish)} fish`}>
              <FishIcon className="h-6 w-6" /> {fmt(pantry.fish)}
            </span>
            <span ref={berryChip} className="flex items-center gap-1.5 text-river" aria-label={`${fmt(pantry.berries)} berries`}>
              <BerryIcon className="h-6 w-6" /> {fmt(pantry.berries)}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pantry.fish < 1} onClick={() => void doFeed('fish')} className={`${button} bg-honey text-bark-dark hover:brightness-95`}>
              Feed 1 fish
            </button>
            <button type="button" disabled={pantry.berries < 1} onClick={() => void doFeed('berry')} className={`${button} bg-honey text-bark-dark hover:brightness-95`}>
              Feed 1 berry
            </button>
            <button type="button" disabled={empty} onClick={() => void doFeed('all')} className={`${button} bg-bark text-cream hover:bg-bark-dark`}>
              Feed all
            </button>
          </div>
          {empty && <p className="mt-2 text-xs text-bark/60">Your pantry is empty.</p>}
        </div>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-sand pt-3 text-center text-sm">
        <div><dt className="text-bark/60">Asked</dt><dd className="text-lg font-bold">{stats.asked}</dd></div>
        <div><dt className="text-bark/60">Answered</dt><dd className="text-lg font-bold">{stats.answered}</dd></div>
      </dl>
      {flights.map((f) => (
        <Flier key={f.id} flight={f} onDone={landed} />
      ))}
    </div>
  )
}

function OwlCard({ user }: { user: User }) {
  const { state, me } = useStore()
  const reduced = usePrefersReducedMotion()
  const stats = userStats(state, user.id, me)
  const progress = owlProgress(state, user.id)
  const imageRef = useRef<HTMLDivElement>(null)

  // A little pop when the owl levels up.
  const lastLevel = useRef(progress.level)
  useEffect(() => {
    if (progress.level > lastLevel.current && !reduced) {
      imageRef.current?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.16) rotate(-3deg)' }, { transform: 'scale(1)' }],
        { duration: 600, easing: 'cubic-bezier(.3, 1.6, .5, 1)' },
      )
    }
    lastLevel.current = progress.level
  }, [progress.level, reduced])

  const pct = progress.maxed ? 100 : (progress.intoLevel / progress.per) * 100
  return (
    <div className="rounded-2xl border border-sand bg-white p-4 shadow-sm">
      <div className="flex justify-center rounded-xl bg-gradient-to-b from-indigo-100 to-amber-50 pt-3">
        <div ref={imageRef} style={{ transformOrigin: '50% 90%' }}>
          <OwlImage level={progress.level} size={150} />
        </div>
      </div>
      <div className="mt-3 text-center">
        <p className="text-lg font-extrabold text-bark">{user.name}</p>
        <p className="text-sm text-bark/70">
          Level {progress.level + 1} · {OWL_NAMES[progress.level]}
        </p>
      </div>
      <div className="mt-2">
        <div className="h-2 overflow-hidden rounded-full bg-sand">
          <div className="h-full rounded-full bg-moss" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-center text-xs text-bark/60">
          {progress.maxed ? 'Wisest owl reached!' : `${progress.toNext} more answer${progress.toNext === 1 ? '' : 's'} to level up`}
        </p>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-sand pt-3 text-center text-sm">
        <div><dt className="text-bark/60">Asked</dt><dd className="text-lg font-bold">{stats.asked}</dd></div>
        <div><dt className="text-bark/60">Answered</dt><dd className="text-lg font-bold">{stats.answered}</dd></div>
      </dl>
    </div>
  )
}

/** A person's card in this class: a bear (students) or an owl (TAs and professors). */
export function BearCard({ userId, big = false, feedable = false }: { userId: string; big?: boolean; feedable?: boolean }) {
  const { state } = useStore()
  const user = userById(state, userId)
  if (!user) return <p>User not found.</p>
  return user.role === 'owl' ? <OwlCard user={user} /> : <StudentCard user={user} big={big} feedable={feedable} />
}
