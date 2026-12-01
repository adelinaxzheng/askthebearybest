import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { fmt, timeLeft } from '../lib/format'
import { COURSE_ID } from '../lib/seed'
import { useStore } from '../store/useStore'

export function OwlPage() {
  const { state, me, addEvent, removeEvent } = useStore()
  const [name, setName] = useState('')
  const [mult, setMult] = useState(2)
  const [hours, setHours] = useState(24)
  if (me.role !== 'owl') return <Navigate to={`/c/${COURSE_ID}`} replace />

  const now = Date.now()
  const events = state.events.filter((e) => e.endsAt > now)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    addEvent(name.trim(), mult, hours)
    setName('')
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-extrabold text-bark">Owl panel: bonus events</h1>
      <p className="mt-1 text-sm text-bark/70">
        While an event is active, all fish and berries earned are multiplied. Overlapping events use the highest multiplier.
      </p>
      <form onSubmit={submit} className="mt-4 grid gap-3 rounded-2xl border border-sand bg-white p-4 shadow-sm sm:grid-cols-[1fr_90px_110px_auto]">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Event name (e.g. Day before the final)" className="rounded-lg border border-sand px-3 py-2 outline-none focus:border-honey" />
        <label className="text-xs text-bark/60">Multiplier
          <input type="number" min={1} step={0.5} value={mult} onChange={(e) => setMult(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-sand px-2 py-1.5 text-base text-bark-dark" />
        </label>
        <label className="text-xs text-bark/60">Duration (hours)
          <input type="number" min={1} value={hours} onChange={(e) => setHours(Number(e.target.value))} className="mt-0.5 w-full rounded-lg border border-sand px-2 py-1.5 text-base text-bark-dark" />
        </label>
        <button className="self-end rounded-full bg-honey px-4 py-2 text-sm font-bold text-bark-dark hover:brightness-95">Start event</button>
      </form>
      <h2 className="mb-2 mt-6 font-bold text-bark">Active and upcoming</h2>
      <ul className="space-y-2">
        {events.length === 0 && <li className="text-sm text-bark/60">No events running.</li>}
        {events.map((e) => (
          <li key={e.id} className="flex items-center gap-3 rounded-xl border border-sand bg-white px-4 py-2">
            <span className="font-bold">{e.name}</span>
            <span className="text-sm text-bark/70">{fmt(e.multiplier)}x · ends in {timeLeft(e.endsAt, now)}</span>
            <button type="button" onClick={() => removeEvent(e.id)} className="ml-auto text-xs font-semibold text-red-700 hover:underline">End</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
