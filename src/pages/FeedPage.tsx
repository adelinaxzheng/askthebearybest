import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BearCard } from '../components/BearCard'
import { VoteButtons } from '../components/VoteButtons'
import { timeAgo } from '../lib/format'
import { COURSE_ID } from '../lib/seed'
import { answersFor, authorLabel, postScore } from '../lib/selectors'
import { useStore } from '../store/useStore'

export function FeedPage() {
  const { state, me, ask } = useStore()
  const [sort, setSort] = useState<'new' | 'top'>('new')
  const [asking, setAsking] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [anon, setAnon] = useState(false)

  const questions = state.posts
    .filter((p) => p.kind === 'question' && !p.deleted)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return sort === 'new' ? b.createdAt - a.createdAt : postScore(state, b) - postScore(state, a)
    })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    ask(title.trim(), body.trim(), anon)
    setTitle('')
    setBody('')
    setAnon(false)
    setAsking(false)
  }

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_260px]">
      <section>
        <div className="mb-4 flex items-center gap-3">
          <h1 className="text-xl font-extrabold text-bark">Questions</h1>
          <div className="flex rounded-full bg-sand p-0.5 text-sm font-semibold">
            {(['new', 'top'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSort(k)}
                className={`rounded-full px-3 py-0.5 ${sort === k ? 'bg-white text-bark shadow-sm' : 'text-bark/70'}`}
              >
                {k === 'new' ? 'Newest' : 'Top'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setAsking((v) => !v)}
            className="ml-auto rounded-full bg-bark px-4 py-1.5 text-sm font-bold text-cream hover:bg-bark-dark"
          >
            {asking ? 'Cancel' : 'Ask a question'}
          </button>
        </div>

        {asking && (
          <form onSubmit={submit} className="mb-4 space-y-3 rounded-2xl border border-sand bg-white p-4 shadow-sm">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Question title"
              className="w-full rounded-lg border border-sand px-3 py-2 font-semibold outline-none focus:border-honey"
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Add details so classmates can help"
              rows={4}
              className="w-full rounded-lg border border-sand px-3 py-2 outline-none focus:border-honey"
            />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
                Post anonymously (owls can still see who you are)
              </label>
              <button className="rounded-full bg-honey px-4 py-1.5 text-sm font-bold text-bark-dark hover:brightness-95">
                Post question
              </button>
            </div>
          </form>
        )}

        <ul className="space-y-3">
          {questions.map((q) => {
            const n = answersFor(state, q.id).length
            return (
              <li key={q.id} className="flex gap-3 rounded-2xl border border-sand bg-white p-4 shadow-sm">
                <VoteButtons post={q} />
                <div className="min-w-0 flex-1">
                  <Link to={`/c/${COURSE_ID}/q/${q.id}`} className="block">
                    {q.pinned && (
                      <span className="mr-2 rounded bg-honey/40 px-1.5 py-0.5 text-xs font-bold uppercase text-bark">Pinned</span>
                    )}
                    <span className="font-bold text-bark hover:underline">{q.title}</span>
                    <p className="mt-1 line-clamp-2 text-sm text-bark-dark/80">{q.body}</p>
                  </Link>
                  <p className="mt-2 text-xs text-bark/60">
                    {authorLabel(state, q, me)} · {timeAgo(q.createdAt)} ·{' '}
                    <span className={n === 0 ? 'font-semibold text-fish' : ''}>
                      {n === 0 ? 'Unanswered: feed a bear!' : `${n} answer${n === 1 ? '' : 's'}`}
                    </span>
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
      <aside className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-bark/60">
          {me.role === 'owl' ? 'You' : 'Your bear'}
        </h2>
        <BearCard userId={me.id} />
      </aside>
    </div>
  )
}
