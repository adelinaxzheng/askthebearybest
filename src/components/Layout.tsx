import { Link, Navigate, NavLink, Outlet, useLocation, useParams } from 'react-router-dom'
import { fmt, timeLeft } from '../lib/format'
import { CourseProvider } from '../store/CourseProvider'
import { useStore } from '../store/useStore'
import { useWorld } from '../store/useWorld'
import { GearIcon, HeadIcon, HomeIcon, OwlBadge } from './icons'

/** App-wide chrome: home icon + brand (links to the class list) and the demo account switcher. */
export function RootLayout() {
  const { world, person, setPerson } = useWorld()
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
          <label className="ml-auto flex items-center gap-2 text-xs text-bark/70">
            Viewing as
            <select
              value={person.id}
              onChange={(e) => setPerson(e.target.value)}
              className="rounded-md border border-sand bg-white px-2 py-1 text-sm text-bark-dark"
            >
              {world.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}

/** Guards /c/:courseId: you only see classes you're in. */
export function CourseLayout() {
  const { courseId = '' } = useParams()
  const { world, person } = useWorld()
  const inClass = world.classes[courseId]?.users.some((u) => u.id === person.id)
  if (!inClass) return <Navigate to="/" replace />
  return (
    <CourseProvider courseId={courseId}>
      <CourseShell />
    </CourseProvider>
  )
}

function CourseShell() {
  const { state, me, course, base } = useStore()
  const now = Date.now()
  const active = state.events.filter((e) => e.startsAt <= now && now < e.endsAt)
  const { pathname } = useLocation()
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
          <NavLink to={`${base}/u/${me.id}`} aria-label="My profile" title="My profile" className={({ isActive }) => tab(isActive)}>
            <HeadIcon />
          </NavLink>
          {me.role === 'owl' && (
            <NavLink to={`${base}/owl`} aria-label="Owl panel" title="Owl panel: events and sections" className={({ isActive }) => tab(isActive)}>
              <GearIcon />
            </NavLink>
          )}
        </nav>
      </div>
      {active.map((e) => (
        <div key={e.id} className="rounded-xl bg-honey px-4 py-1.5 text-center text-sm font-bold text-bark-dark">
          {e.name}: {fmt(e.multiplier)}x fish and berries for the next {timeLeft(e.endsAt, now)}
        </div>
      ))}
      <Outlet />
    </div>
  )
}
