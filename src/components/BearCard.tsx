import { Link } from 'react-router-dom'
import { TIER_NAMES } from '../lib/bear'
import { fmt } from '../lib/format'
import { COURSE_ID } from '../lib/seed'
import { userById, userStats } from '../lib/selectors'
import { useStore } from '../store/useStore'
import { BearImage } from './BearImage'
import { BerryIcon, FishIcon, OwlBadge } from './icons'

export function BearCard({ userId, big = false }: { userId: string; big?: boolean }) {
  const { state, me } = useStore()
  const user = userById(state, userId)
  if (!user) return <p>User not found.</p>
  const stats = userStats(state, userId, me)
  const thresholds = state.settings.bearTierThresholdsLbs
  const next = thresholds[stats.tier]
  const prev = stats.tier > 0 ? thresholds[stats.tier - 1] : 0
  const pct = next === undefined ? 100 : Math.min(100, ((stats.weight - prev) / (next - prev)) * 100)

  return (
    <div className="rounded-2xl border border-sand bg-white p-4 shadow-sm">
      {user.role === 'owl' ? (
        <div className="flex flex-col items-center gap-2 py-4 text-bark">
          <OwlBadge className="h-20 w-20" />
          <p className="text-lg font-bold">{user.name}</p>
          <p className="text-sm text-bark/70">Owls watch over the zoo. No bear needed.</p>
        </div>
      ) : (
        <>
          <div className="flex justify-center rounded-xl bg-gradient-to-b from-sky-100 to-emerald-100 pt-3">
            <BearImage tier={stats.tier} size={big ? 220 : 150} />
          </div>
          <div className="mt-3 text-center">
            <Link to={`/c/${COURSE_ID}/u/${user.id}`} className="text-lg font-extrabold text-bark hover:underline">
              {user.bearName}
            </Link>
            <p className="text-sm text-bark/70">
              {user.name}'s bear · {TIER_NAMES[stats.tier]}
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{fmt(Math.round(stats.weight))} lbs</p>
          </div>
          <div className="mt-2" title={next === undefined ? 'Max tier' : `${fmt(Math.ceil(next - stats.weight))} lbs to next tier`}>
            <div className="h-2 overflow-hidden rounded-full bg-sand">
              <div className="h-full rounded-full bg-moss" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-center text-xs text-bark/60">
              {next === undefined ? 'Fattest tier reached!' : `${fmt(Math.ceil(next - stats.weight))} lbs to next tier`}
            </p>
          </div>
          <div className="mt-3 flex justify-center gap-4 text-sm font-semibold">
            <span className="flex items-center gap-1 text-fish"><FishIcon /> {fmt(stats.fish)} fish</span>
            <span className="flex items-center gap-1 text-river"><BerryIcon /> {fmt(stats.berries)} berries</span>
          </div>
        </>
      )}
      <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-sand pt-3 text-center text-sm">
        <div><dt className="text-bark/60">Asked</dt><dd className="text-lg font-bold">{stats.asked}</dd></div>
        <div><dt className="text-bark/60">Answered</dt><dd className="text-lg font-bold">{stats.answered}</dd></div>
      </dl>
    </div>
  )
}
