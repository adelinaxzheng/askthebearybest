import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { earnedForPosting } from '../lib/bear'
import { KIND_LABEL, REWARD_HINT } from '../lib/postKinds'
import type { TopLevelKind } from '../lib/types'
import { useFoodPop } from '../components/useFoodPop'
import { useStore } from '../store/useStore'

/** Composer shown in the right pane. */
export function NewPostPage() {
  const { state, me, base, post } = useStore()
  const navigate = useNavigate()
  const { announce } = useFoodPop()
  const [kind, setKind] = useState<TopLevelKind>('question')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [anon, setAnon] = useState(false)
  const [sectionId, setSectionId] = useState('')

  const kinds: TopLevelKind[] = me.role === 'owl' ? ['question', 'post', 'announcement'] : ['question', 'post']
  const active = kinds.includes(kind) ? kind : 'question' // viewer switched to a student
  const hint = REWARD_HINT[me.role === 'owl' ? 'owl' : 'student'][active]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return // the body is optional
    if (active !== 'announcement') announce(earnedForPosting(state, active, Date.now()))
    const id = await post(active, title.trim(), body.trim(), anon, sectionId || null)
    if (id) navigate(`${base}/p/${id}`)
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-sand bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-bark">New post</h1>
        <Link to={base} className="text-sm font-semibold text-river hover:underline">Cancel</Link>
      </div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Post type">
        {kinds.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={active === k}
            onClick={() => setKind(k)}
            className={`rounded-full px-3 py-1 text-sm font-bold ${active === k ? 'bg-honey text-bark-dark' : 'bg-sand text-bark hover:brightness-95'}`}
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      {hint && <p className="text-xs text-bark/70">{hint}</p>}
      {state.sections.length > 0 && (
        <label className="block text-xs text-bark/60">
          Section (optional)
          <select
            id="compose-section"
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            className="ml-2 rounded-md border border-sand bg-white px-2 py-1 text-sm text-bark-dark"
          >
            <option value="">No section</option>
            {state.sections.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
      )}
      <input
        id="compose-title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title"
        className="w-full rounded-lg border border-sand px-3 py-2 font-semibold outline-none focus:border-honey"
      />
      <textarea
        id="compose-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={active === 'question' ? `Add details so ${me.role === 'owl' ? 'students' : 'classmates'} can help` : 'Write something'}
        rows={8}
        className="w-full rounded-lg border border-sand px-3 py-2 outline-none focus:border-honey"
      />
      <div className="flex items-center justify-between">
        {active === 'announcement' ? (
          <span className="text-sm text-bark/60">Announcements are never anonymous.</span>
        ) : (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
            Post anonymously (owls can still see who you are)
          </label>
        )}
        <button className="rounded-full bg-honey px-4 py-1.5 text-sm font-bold text-bark-dark hover:brightness-95">
          Post
        </button>
      </div>
    </form>
  )
}
