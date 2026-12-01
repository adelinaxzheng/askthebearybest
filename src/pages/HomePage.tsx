import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BearImage } from '../components/BearImage'
import { BerryIcon, FishIcon, OwlBadge } from '../components/icons'
import { TIER_NAMES } from '../lib/bear'
import { fmt } from '../lib/format'
import { repliesFor, userStats } from '../lib/selectors'
import { useWorld } from '../store/useWorld'

/** Every class I'm in, each with its own bear. Shown even when there is only one. */
export function HomePage() {
  const { world, person, join } = useWorld()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [bearName, setBearName] = useState('')
  const [error, setError] = useState('')

  const classes = world.courses.flatMap((course) => {
    const state = world.classes[course.id]
    const me = state.users.find((u) => u.id === person.id)
    return me ? [{ course, state, me }] : []
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const result = join(code, bearName)
    if (result.ok) navigate(`/c/${result.courseId}`)
    else setError(result.error)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-bark">Welcome back, {person.name}</h1>
        <p className="text-sm text-bark/70">
          {classes.length === 0
            ? 'You are not in any classes yet. Join one with a code below.'
            : `Your ${classes.length === 1 ? 'class' : 'classes'}. Every class has its own bear.`}
        </p>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {classes.map(({ course, state, me }) => {
          const stats = userStats(state, me.id, me)
          const unanswered = state.posts.filter(
            (p) => p.kind === 'question' && !p.deleted && repliesFor(state, p.id).length === 0,
          ).length
          return (
            <li key={course.id}>
              <Link
                to={`/c/${course.id}`}
                className="flex h-full gap-4 rounded-2xl border border-sand bg-white p-4 shadow-sm transition hover:border-honey hover:shadow"
              >
                <div className="grid w-28 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-sky-100 to-emerald-100">
                  {me.role === 'owl' ? <OwlBadge className="h-16 w-16 text-bark" /> : <BearImage tier={stats.tier} size={104} />}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-extrabold text-bark">{course.name}</h2>
                  {me.role === 'owl' ? (
                    <p className="mt-1 text-sm text-bark/70">You're an owl in this class.</p>
                  ) : (
                    <>
                      <p className="mt-1 text-sm text-bark/70">
                        {me.bearName} · {TIER_NAMES[stats.tier]}
                      </p>
                      <p className="text-xl font-extrabold tabular-nums">{fmt(Math.round(stats.weight))} lbs</p>
                      <p className="mt-1 flex gap-3 text-xs font-semibold">
                        <span className="flex items-center gap-1 text-fish"><FishIcon className="h-3.5 w-3.5" /> {fmt(stats.fish)}</span>
                        <span className="flex items-center gap-1 text-river"><BerryIcon className="h-3.5 w-3.5" /> {fmt(stats.berries)}</span>
                      </p>
                    </>
                  )}
                  <p className="mt-2 text-xs text-bark/60">
                    {unanswered === 0 ? 'All questions answered' : `${unanswered} unanswered question${unanswered === 1 ? '' : 's'}`}
                  </p>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>

      <form onSubmit={submit} className="max-w-xl space-y-3 rounded-2xl border border-dashed border-bark/30 bg-white/60 p-4">
        <h2 className="font-bold text-bark">Join a class</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-xs text-bark/60">Class code
            <input
              id="join-code"
              value={code}
              onChange={(e) => { setCode(e.target.value); setError('') }}
              placeholder="e.g. APMA-2026"
              className="mt-0.5 w-full rounded-lg border border-sand bg-white px-3 py-2 text-base text-bark-dark outline-none focus:border-honey"
            />
          </label>
          <label className="text-xs text-bark/60">Name your bear (students)
            <input
              id="join-bear"
              value={bearName}
              onChange={(e) => setBearName(e.target.value)}
              placeholder="Bear"
              className="mt-0.5 w-full rounded-lg border border-sand bg-white px-3 py-2 text-base text-bark-dark outline-none focus:border-honey"
            />
          </label>
          <button className="self-end rounded-full bg-honey px-4 py-2 text-sm font-bold text-bark-dark hover:brightness-95">Join</button>
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <p className="text-xs text-bark/60">Demo codes: APMA-2026 (student), APMA-OWL (owl), SOFT-2026, ALGO-2026.</p>
      </form>
    </div>
  )
}
