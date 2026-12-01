import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { fmt, timeLeft } from '../lib/format'
import { useStore } from '../store/useStore'

function SectionRow({ id, name, count }: { id: string; name: string; count: number }) {
  const { renameSection, removeSection } = useStore()
  const [value, setValue] = useState(name)
  const changed = value.trim() !== name && value.trim() !== ''
  return (
    <li className="flex items-center gap-2 rounded-xl border border-sand bg-white px-3 py-2">
      <input
        aria-label={`Rename section ${name}`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="min-w-0 flex-1 rounded-md border border-transparent px-2 py-1 font-bold outline-none hover:border-sand focus:border-honey"
      />
      <span className="whitespace-nowrap text-xs text-bark/60">{count} thread{count === 1 ? '' : 's'}</span>
      {changed && (
        <button type="button" onClick={() => renameSection(id, value)} className="text-xs font-semibold text-river hover:underline">
          Save
        </button>
      )}
      <button type="button" onClick={() => removeSection(id)} className="text-xs font-semibold text-red-700 hover:underline">
        Delete
      </button>
    </li>
  )
}

function SectionsPanel() {
  const { state, addSection } = useStore()
  const [name, setName] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    addSection(name)
    setName('')
  }
  return (
    <section className="mt-10">
      <h2 className="text-xl font-extrabold text-bark">Sections</h2>
      <p className="mt-1 text-sm text-bark/70">
        Topics students can tag their questions and posts with, so the board is easy to filter. Deleting a section keeps its threads and just removes the tag.
      </p>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input
          id="new-section"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New section (e.g. Homework 3)"
          className="min-w-0 flex-1 rounded-lg border border-sand bg-white px-3 py-2 outline-none focus:border-honey"
        />
        <button className="rounded-full bg-honey px-4 py-2 text-sm font-bold text-bark-dark hover:brightness-95">Add section</button>
      </form>
      <ul className="mt-3 space-y-2">
        {state.sections.length === 0 && <li className="text-sm text-bark/60">No sections yet.</li>}
        {state.sections.map((sec) => (
          <SectionRow
            key={`${sec.id}:${sec.name}`}
            id={sec.id}
            name={sec.name}
            count={state.posts.filter((p) => p.sectionId === sec.id && !p.deleted).length}
          />
        ))}
      </ul>
    </section>
  )
}

export function OwlPage() {
  const { state, me, base, addEvent, removeEvent } = useStore()
  const [name, setName] = useState('')
  const [mult, setMult] = useState(2)
  const [hours, setHours] = useState(24)
  if (me.role !== 'owl') return <Navigate to={base} replace />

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
      <SectionsPanel />
    </div>
  )
}
