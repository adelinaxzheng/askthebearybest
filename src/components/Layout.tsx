import { Link, Navigate, NavLink, Outlet, useLocation, useParams } from 'react-router-dom'
import { pantryOf } from '../lib/bear'
import { fmt, timeLeft } from '../lib/format'
import { CourseProvider } from '../store/CourseProvider'
import { useStore } from '../store/useStore'
import { useAuth } from '../store/useAuth'
import { useDirectory } from '../store/useDirectory'
import { FoodPopProvider } from './FoodPop'
import { GearIcon, HeadIcon, HomeIcon, OwlBadge } from './icons'

/** App-wide chrome: home icon + brand (links to the class list) and who's signed in. */
export function RootLayout() {
  const auth = useAuth()
  return (
    <div className="min-h-screen">
      <header className="border-b border-sand bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link
            to="/"
            aria-label="Ask the Beary Best, go to my classes"
            title="Home: all my classes"
            className="flex items-center gap-2 rounded-lg text-lg font-extrabold tracking-tight text-bark hover:text-bark-dark"
          >
            <HomeIcon className="h-6 w-6" />
            Ask the Beary Best
          </Link>
          {auth.demoPeople && auth.person ? (
            <label className="ml-auto flex items-center gap-2 text-xs text-bark/70">
              Viewing as
              <select
                value={auth.person.id}
                onChange={(e) => auth.setDemoPerson?.(e.target.value)}
                className="rounded-md border border-sand bg-white px-2 py-1 text-sm text-bark-dark"
              >
                {auth.demoPeople.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            auth.person && (
              <div className="ml-auto flex items-center gap-3 text-sm">
                <span className="text-bark/70">
                  Signed in as <strong className="text-bark">{auth.person.name}</strong>
                </span>
                <button type="button" onClick={() => void auth.signOut()} className="rounded-full border border-bark/30 px-3 py-1 text-xs font-bold text-bark hover:bg-sand">
                  Sign out
                </button>
              </div>
            )
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}

/** Everything except the login page needs a signed-in user. */
export function RequireAuth() {
  const { status } = useAuth()
  if (status === 'loading') return <p className="py-10 text-center text-bark/70">Loading…</p>
  if (status === 'signedOut') return <Navigate to="/login" replace />
  return <Outlet />
}

/** Guards /c/:courseId: you only see classes you're in. */
export function CourseLayout() {
  const { courseId = '' } = useParams()
  const { classes, loading } = useDirectory()
  if (loading) return <p className="py-10 text-center text-bark/70">Loading…</p>
  if (!classes.some((c) => c.course.id === courseId)) return <Navigate to="/" replace />
  return (
    <CourseProvider courseId={courseId}>
      <CourseShell />
    </CourseProvider>
  )
}

function CourseShell() {
  const { state, me, course, base, error, clearError } = useStore()
  const now = Date.now()
  const active = state.events.filter((e) => e.startsAt <= now && now < e.endsAt)
  const { pathname } = useLocation()
  // Food waiting in the pantry: a count on the profile tab brings people back to feed their bear.
  const waiting = state.feeding && me.role === 'student' ? pantryOf(state.ledger, state.fed, me.id) : { fish: 0, berries: 0 }
  const toFeed = Math.ceil(waiting.fish + waiting.berries - 1e-9)
  const tab = (active: boolean) =>
    `grid place-items-center rounded-full px-3 py-1 text-sm font-semibold ${active ? 'bg-bark text-cream' : 'text-bark hover:bg-sand'}`
  // The Feed tab covers the post list, a selected post and the composer.
  const feedActive = pathname === base || pathname === `${base}/` || pathname.startsWith(`${base}/p/`) || pathname === `${base}/new`

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-bold text-bark">{course.name}</span>
        {me.role === 'owl' && (
          <span className="flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-xs font-bold text-bark">
            <OwlBadge className="h-4 w-4" /> Owl
          </span>
        )}
        <nav className="ml-auto flex gap-1">
          <Link to={base} aria-current={feedActive ? 'page' : undefined} className={tab(feedActive)}>Feed</Link>
          <NavLink to={`${base}/leaderboard`} className={({ isActive }) => tab(isActive)}>Leaderboard</NavLink>
          <NavLink
            to={`${base}/u/${me.id}`}
            aria-label={toFeed > 0 ? `My profile, ${toFeed} to feed` : 'My profile'}
            title={toFeed > 0 ? `My profile: ${toFeed} to feed your bear` : 'My profile'}
            className={({ isActive }) => `relative ${tab(isActive)}`}
          >
            <HeadIcon />
            {toFeed > 0 && (
              <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-fish px-1 text-[10px] font-extrabold leading-none text-white">
                {toFeed > 99 ? '99+' : toFeed}
              </span>
            )}
          </NavLink>
          {me.role === 'owl' && (
            <NavLink to={`${base}/owl`} aria-label="Owl panel" title="Owl panel: events and sections" className={({ isActive }) => tab(isActive)}>
              <GearIcon />
            </NavLink>
          )}
        </nav>
      </div>
      {error && (
        <div role="alert" className="flex items-center gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800">
          <span className="flex-1">{error}</span>
          <button type="button" onClick={clearError} className="underline">Dismiss</button>
        </div>
      )}
      {active.map((e) => (
        <div key={e.id} className="rounded-xl bg-honey px-4 py-1.5 text-center text-sm font-bold text-bark-dark">
          {e.name}: {fmt(e.multiplier)}x fish and berries for the next {timeLeft(e.endsAt, now)}
        </div>
      ))}
      <FoodPopProvider>
        <Outlet />
      </FoodPopProvider>
    </div>
  )
}
