import { Link, NavLink, Outlet } from 'react-router-dom'
import { fmt, timeLeft } from '../lib/format'
import { COURSE_ID, COURSE_NAME } from '../lib/seed'
import { useStore } from '../store/useStore'
import { OwlBadge } from './icons'

const base = `/c/${COURSE_ID}`

export function Layout() {
  const { state, me, setCurrentUser } = useStore()
  const now = Date.now()
  const active = state.events.filter((e) => e.startsAt <= now && now < e.endsAt)
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3 py-1 text-sm font-semibold ${isActive ? 'bg-bark text-cream' : 'text-bark hover:bg-sand'}`

  return (
    <div className="min-h-screen">
      <header className="border-b border-sand bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link to={base} className="text-lg font-extrabold tracking-tight text-bark">
            Fat Bear Ed Stem
          </Link>
          <span className="hidden text-sm text-bark/70 sm:inline">{COURSE_NAME}</span>
          <nav className="flex gap-1">
            <NavLink to={base} end className={link}>Questions</NavLink>
            <NavLink to={`${base}/u/${me.id}`} className={link}>My profile</NavLink>
            {me.role === 'owl' && <NavLink to={`${base}/owl`} className={link}>Owl panel</NavLink>}
          </nav>
          <label className="ml-auto flex items-center gap-2 text-xs text-bark/70">
            Viewing as
            <select
              value={me.id}
              onChange={(e) => setCurrentUser(e.target.value)}
              className="rounded-md border border-sand bg-white px-2 py-1 text-sm text-bark-dark"
            >
              {state.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}{u.role === 'owl' ? ' (owl)' : ''}
                </option>
              ))}
            </select>
            {me.role === 'owl' && <OwlBadge className="h-5 w-5 text-bark" />}
          </label>
        </div>
      </header>
      {active.map((e) => (
        <div key={e.id} className="bg-honey text-center text-sm font-bold text-bark-dark">
          <div className="mx-auto max-w-5xl px-4 py-1.5">
            {e.name}: {fmt(e.multiplier)}x fish and berries for the next {timeLeft(e.endsAt, now)}
          </div>
        </div>
      ))}
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
