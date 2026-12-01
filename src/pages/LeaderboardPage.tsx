import { Link } from 'react-router-dom'
import { BearImage } from '../components/BearImage'
import { fmt } from '../lib/format'
import { leaderboard } from '../lib/selectors'
import { useStore } from '../store/useStore'

/** Per-class ranking of students' bears by weight. Owls have no bears, so they aren't listed. */
export function LeaderboardPage() {
  const { state, me, base, course } = useStore()
  const rows = leaderboard(state, me)

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-xl font-extrabold text-bark">Leaderboard</h1>
      <p className="mt-1 text-sm text-bark/70">The fattest bear in {course.name} wins. Answer questions and earn upvotes to feed yours.</p>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-sand bg-white shadow-sm">
        <table className="w-full min-w-[420px] text-left">
          <thead className="border-b border-sand text-xs uppercase tracking-wide text-bark/60">
            <tr>
              <th scope="col" className="w-14 px-4 py-2.5">Rank</th>
              <th scope="col" className="px-2 py-2.5">Student</th>
              <th scope="col" className="px-2 py-2.5">Bear</th>
              <th scope="col" className="px-4 py-2.5 text-right">Weight</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand">
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-bark/60">No students in this class yet.</td>
              </tr>
            )}
            {rows.map((r) => {
              const mine = r.userId === me.id
              return (
                <tr key={r.userId} className={mine ? 'bg-honey/25' : 'hover:bg-cream'} aria-current={mine ? 'true' : undefined}>
                  <td className="px-4 py-2 text-lg font-extrabold tabular-nums text-bark">{r.rank}</td>
                  <td className="px-2 py-2 font-bold">
                    <Link to={`${base}/u/${r.userId}`} className="hover:underline">
                      {r.name}
                    </Link>
                    {mine && <span className="ml-2 rounded-full bg-bark px-2 py-0.5 text-[10px] font-bold uppercase text-cream">You</span>}
                  </td>
                  <td className="px-2 py-2">
                    <span className="flex items-center gap-2">
                      <BearImage tier={r.tier} size={44} />
                      <span className="font-semibold text-bark">{r.bearName}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right font-extrabold tabular-nums">{fmt(Math.round(r.weight))} lbs</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
