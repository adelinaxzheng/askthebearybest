import { useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { timeAgo } from '../lib/format'
import { KIND_BADGE, KIND_LABEL } from '../lib/postKinds'
import { postScore, repliesFor, sectionName } from '../lib/selectors'
import type { TopLevelKind } from '../lib/types'
import { AuthorTag } from '../components/AuthorTag'
import { useStore } from '../store/useStore'

type TypeFilter = 'all' | TopLevelKind
const TYPES: { key: TypeFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'question', label: 'Questions' },
  { key: 'post', label: 'Posts' },
  { key: 'announcement', label: 'Announcements' },
]

/**
 * Ed-style split board: filterable post list on the left, the selected post
 * (or the composer) on the right. On phones only one pane shows at a time.
 */
export function BoardLayout() {
  const { state, base } = useStore()
  const { pathname } = useLocation()
  const detailOpen = pathname.replace(/\/$/, '') !== base

  const [type, setType] = useState<TypeFilter>('all')
  const [section, setSection] = useState('all')
  const [sort, setSort] = useState<'new' | 'top'>('new')
  const [unanswered, setUnanswered] = useState(false)
  const [query, setQuery] = useState('')

  const threads = useMemo(() => {
    const q = query.trim().toLowerCase()
    return state.posts
      .filter((p) => p.parentId === null && !p.deleted)
      .filter((p) => type === 'all' || p.kind === type)
      .filter((p) => section === 'all' || p.sectionId === section)
      .filter((p) => !unanswered || (p.kind === 'question' && repliesFor(state, p.id).length === 0))
      .filter((p) => !q || `${p.title ?? ''} ${p.body}`.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return sort === 'new' ? b.createdAt - a.createdAt : postScore(state, b) - postScore(state, a)
      })
  }, [state, type, section, sort, unanswered, query])

  const filtersOn = type !== 'all' || section !== 'all' || unanswered || query !== ''
  const clear = () => {
    setType('all')
    setSection('all')
    setUnanswered(false)
    setQuery('')
  }

  return (
    <div className="grid gap-4 md:h-[calc(100vh-15rem)] md:min-h-[30rem] md:grid-cols-[minmax(280px,360px)_1fr]">
      {/* Left: list + filters */}
      <aside
        className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-sand bg-white shadow-sm ${
          detailOpen ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="space-y-2 border-b border-sand p-3">
          <div className="flex items-center gap-2">
            <input
              id="post-search"
              type="search"
              aria-label="Search posts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search posts"
              className="min-w-0 flex-1 rounded-lg border border-sand px-3 py-1.5 text-sm outline-none focus:border-honey"
            />
            <Link to={`${base}/new`} className="whitespace-nowrap rounded-full bg-bark px-3 py-1.5 text-sm font-bold text-cream hover:bg-bark-dark">
              + New post
            </Link>
          </div>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter by type">
            {TYPES.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={type === t.key}
                onClick={() => setType(t.key)}
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  type === t.key ? 'bg-bark text-cream' : 'bg-sand text-bark hover:brightness-95'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-bark/70">
            {state.sections.length > 0 && (
              <select
                id="section-filter"
                aria-label="Filter by section"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="rounded-md border border-sand bg-white px-1.5 py-1 text-bark-dark"
              >
                <option value="all">All sections</option>
                {state.sections.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
            <select
              id="sort"
              aria-label="Sort posts"
              value={sort}
              onChange={(e) => setSort(e.target.value as 'new' | 'top')}
              className="rounded-md border border-sand bg-white px-1.5 py-1 text-bark-dark"
            >
              <option value="new">Newest</option>
              <option value="top">Top</option>
            </select>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={unanswered} onChange={(e) => setUnanswered(e.target.checked)} />
              Unanswered
            </label>
            {filtersOn && (
              <button type="button" onClick={clear} className="ml-auto font-semibold text-river hover:underline">
                Clear
              </button>
            )}
          </div>
        </div>

        <ul className="min-h-0 flex-1 divide-y divide-sand overflow-y-auto" aria-label="Posts">
          {threads.length === 0 && <li className="p-4 text-sm text-bark/60">No posts match.</li>}
          {threads.map((t) => {
            const replies = repliesFor(state, t.id).length
            const sec = sectionName(state, t.sectionId)
            const announcement = t.kind === 'announcement'
            const needsAnswer = t.kind === 'question' && replies === 0
            return (
              <li key={t.id}>
                <NavLink
                  to={`${base}/p/${t.id}`}
                  className={({ isActive }) =>
                    `block px-3 py-2.5 ${
                      isActive ? 'bg-honey/25' : announcement ? 'bg-honey/10 hover:bg-honey/20' : 'hover:bg-cream'
                    }`
                  }
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase">
                    <span className={`rounded px-1.5 py-0.5 ${KIND_BADGE[t.kind]}`}>{KIND_LABEL[t.kind]}</span>
                    {t.pinned && !announcement && <span className="rounded bg-honey/40 px-1.5 py-0.5 text-bark">Pinned</span>}
                    {sec && <span className="rounded-full bg-river/10 px-2 py-0.5 normal-case text-river">{sec}</span>}
                  </div>
                  <p className="mt-1 line-clamp-1 font-bold text-bark">{t.title}</p>
                  {t.body && <p className="line-clamp-1 text-xs text-bark-dark/70">{t.body}</p>}
                  <p className="mt-1 flex items-center gap-2 text-[11px] text-bark/60">
                    <span className="flex min-w-0 items-center gap-1">
                      <AuthorTag post={t} size={34} />
                      <span className="whitespace-nowrap">· {timeAgo(t.createdAt)}</span>
                    </span>
                    {!announcement && <span className="ml-auto whitespace-nowrap">▲ {postScore(state, t)}</span>}
                    {t.kind === 'question' && (
                      <span className={`whitespace-nowrap font-semibold ${needsAnswer ? 'text-fish' : ''}`}>
                        {needsAnswer ? 'Unanswered' : `${replies} ans`}
                      </span>
                    )}
                    {t.kind === 'post' && <span className="whitespace-nowrap">{replies} comments</span>}
                  </p>
                </NavLink>
              </li>
            )
          })}
        </ul>
      </aside>

      {/* Right: selected post / composer */}
      <section className={`min-h-0 overflow-y-auto ${detailOpen ? 'block' : 'hidden md:block'}`}>
        <Outlet />
      </section>
    </div>
  )
}
