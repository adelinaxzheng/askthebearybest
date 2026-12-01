import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BearCard } from '../components/BearCard'
import { VoteButtons } from '../components/VoteButtons'
import { timeAgo } from '../lib/format'
import { KIND_BADGE, KIND_LABEL, REWARD_HINT } from '../lib/postKinds'
import { authorLabel, postScore, repliesFor } from '../lib/selectors'
import type { TopLevelKind } from '../lib/types'
import { useStore } from '../store/useStore'

type Filter = 'all' | TopLevelKind
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'question', label: 'Questions' },
  { key: 'post', label: 'Posts' },
  { key: 'announcement', label: 'Announcements' },
]

export function FeedPage() {
  const { state, me, post, base } = useStore()
  const [sort, setSort] = useState<'new' | 'top'>('new')
  const [filter, setFilter] = useState<Filter>('all')
  const [composing, setComposing] = useState(false)
  const [kind, setKind] = useState<TopLevelKind>('question')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [anon, setAnon] = useState(false)

  const kinds: TopLevelKind[] = me.role === 'owl' ? ['question', 'post', 'announcement'] : ['question', 'post']
  const activeKind = kinds.includes(kind) ? kind : 'question' // viewer switched to a student

  const threads = state.posts
    .filter((p) => p.parentId === null && !p.deleted && (filter === 'all' || p.kind === filter))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return sort === 'new' ? b.createdAt - a.createdAt : postScore(state, b) - postScore(state, a)
    })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    post(activeKind, title.trim(), body.trim(), anon)
    setTitle('')
    setBody('')
    setAnon(false)
    setComposing(false)
  }

  const replyLabel = (id: string, k: string) => {
    const n = repliesFor(state, id).length
    if (k === 'announcement') return null
    if (k === 'question') {
      return n === 0 ? (
        <span className="font-semibold text-fish">{me.role === 'owl' ? 'Unanswered: help a student!' : 'Unanswered: feed a bear!'}</span>
      ) : (
        `${n} answer${n === 1 ? '' : 's'}`
      )
    }
    return `${n} comment${n === 1 ? '' : 's'}`
  }

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_260px]">
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-extrabold text-bark">Board</h1>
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
            onClick={() => setComposing((v) => !v)}
            className="ml-auto rounded-full bg-bark px-4 py-1.5 text-sm font-bold text-cream hover:bg-bark-dark"
          >
            {composing ? 'Cancel' : 'New post'}
          </button>
        </div>

        <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by type">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded-full border px-3 py-1 text-sm font-semibold ${
                filter === f.key ? 'border-bark bg-bark text-cream' : 'border-sand bg-white text-bark hover:bg-sand'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {composing && (
          <form onSubmit={submit} className="mb-4 space-y-3 rounded-2xl border border-sand bg-white p-4 shadow-sm">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Post type">
              {kinds.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={activeKind === k}
                  onClick={() => setKind(k)}
                  className={`rounded-full px-3 py-1 text-sm font-bold ${
                    activeKind === k ? 'bg-honey text-bark-dark' : 'bg-sand text-bark hover:brightness-95'
                  }`}
                >
                  {KIND_LABEL[k]}
                </button>
              ))}
            </div>
            <p className="text-xs text-bark/70">{REWARD_HINT[me.role === 'owl' ? 'owl' : 'student'][activeKind]}</p>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              className="w-full rounded-lg border border-sand px-3 py-2 font-semibold outline-none focus:border-honey"
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={activeKind === 'question' ? `Add details so ${me.role === 'owl' ? 'students' : 'classmates'} can help` : 'Write something'}
              rows={4}
              className="w-full rounded-lg border border-sand px-3 py-2 outline-none focus:border-honey"
            />
            <div className="flex items-center justify-between">
              {activeKind === 'announcement' ? (
                <span className="text-sm text-bark/60">Announcements are never anonymous.</span>
              ) : (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
                  Post anonymously (owls can still see who you are)
                </label>
              )}
              <button className="rounded-full bg-honey px-4 py-1.5 text-sm font-bold text-bark-dark hover:brightness-95">
                Post {KIND_LABEL[activeKind].toLowerCase()}
              </button>
            </div>
          </form>
        )}

        <ul className="space-y-3">
          {threads.length === 0 && <li className="text-sm text-bark/60">Nothing here yet.</li>}
          {threads.map((t) => {
            const announcement = t.kind === 'announcement'
            const replies = replyLabel(t.id, t.kind)
            return (
              <li
                key={t.id}
                className={`flex gap-3 rounded-2xl border p-4 shadow-sm ${
                  announcement ? 'border-honey bg-honey/10' : 'border-sand bg-white'
                }`}
              >
                {!announcement && <VoteButtons post={t} />}
                <div className="min-w-0 flex-1">
                  <Link to={`${base}/p/${t.id}`} className="block">
                    <span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-bold uppercase ${KIND_BADGE[t.kind]}`}>
                      {KIND_LABEL[t.kind]}
                    </span>
                    {t.pinned && !announcement && (
                      <span className="mr-2 rounded bg-honey/40 px-1.5 py-0.5 text-xs font-bold uppercase text-bark">Pinned</span>
                    )}
                    <span className="font-bold text-bark hover:underline">{t.title}</span>
                    <p className="mt-1 line-clamp-2 text-sm text-bark-dark/80">{t.body}</p>
                  </Link>
                  <p className="mt-2 text-xs text-bark/60">
                    {authorLabel(state, t, me)} · {timeAgo(t.createdAt)}
                    {replies && <> · {replies}</>}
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
