import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BearImage } from '../components/BearImage'
import { BerryIcon, FishIcon } from '../components/icons'
import { OwlImage } from '../components/OwlImage'
import { OWL_NAMES, TIER_NAMES } from '../lib/bear'
import { fmt } from '../lib/format'
import { useAuth } from '../store/useAuth'
import { useDirectory } from '../store/useDirectory'

/** Every class I'm in, each with its own bear. Shown even when there is only one. */
export function HomePage() {
  const { person, demoPeople } = useAuth()
  const demo = !!demoPeople
  const { classes, loading, join } = useDirectory()
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [bearName, setBearName] = useState('')
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const result = await join(code, bearName)
    setBusy(false)
    if (result.ok) navigate(`/c/${result.courseId}`)
    else setError(result.error)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-bark">Welcome back, {person?.name}</h1>
        {(loading || classes.length === 0) && (
          <p className="text-sm text-bark/70">
            {loading ? 'Loading your classes…' : 'You are not in any classes yet. Join one with a code below.'}
          </p>
        )}
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {classes.map(({ course, role, bearName: bear, tier, weight, fish, berries, unanswered, pantryFish, pantryBerries, owlLevel }) => {
          return (
            <li key={course.id}>
              <Link
                to={`/c/${course.id}`}
                className="flex h-full gap-4 rounded-2xl border border-sand bg-white p-4 shadow-sm transition hover:border-honey hover:shadow"
              >
                <div className="grid w-28 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-sky-100 to-emerald-100">
                  {role === 'owl' ? <OwlImage level={owlLevel} size={104} /> : <BearImage tier={tier} size={104} />}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-extrabold text-bark">{course.name}</h2>
                  {role === 'owl' ? (
                    <p className="mt-1 text-sm text-bark/70">Level {owlLevel + 1} · {OWL_NAMES[owlLevel]}</p>
                  ) : (
                    <>
                      <p className="mt-1 text-sm text-bark/70">
                        {bear} · {TIER_NAMES[tier]}
                      </p>
                      <p className="text-xl font-extrabold tabular-nums">{fmt(Math.round(weight))} lbs</p>
                      <p className="mt-1 flex gap-3 text-xs font-semibold">
                        <span className="flex items-center gap-1 text-fish"><FishIcon className="h-3.5 w-3.5" /> {fmt(fish)}</span>
                        <span className="flex items-center gap-1 text-river"><BerryIcon className="h-3.5 w-3.5" /> {fmt(berries)}</span>
                      </p>
                    </>
                  )}
                  {role === 'student' && pantryFish + pantryBerries > 0 && (
                    <p className="mt-2 text-xs font-bold text-fish">
                      {[pantryFish > 0 && `${fmt(pantryFish)} fish`, pantryBerries > 0 && `${fmt(pantryBerries)} ${pantryBerries === 1 ? 'berry' : 'berries'}`].filter(Boolean).join(' and ')} ready to feed
                    </p>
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
              placeholder={demo ? 'e.g. APMA-2026' : 'Class code'}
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
          <button disabled={busy} className="self-end rounded-full bg-honey px-4 py-2 text-sm font-bold text-bark-dark hover:brightness-95 disabled:opacity-60">Join</button>
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        {demo ? (
          <p className="text-xs text-bark/60">Demo codes: APMA-2026 (student), APMA-OWL (owl), SOFT-2026, ALGO-2026.</p>
        ) : (
          <p className="text-xs text-bark/60">Ask your instructor for the class code. Capital letters and hyphens don't matter.</p>
        )}
      </form>
    </div>
  )
}
