import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FishIcon } from '../components/icons'
import { VoteButtons } from '../components/VoteButtons'
import { timeAgo } from '../lib/format'
import { COURSE_ID } from '../lib/seed'
import { KIND_BADGE, KIND_LABEL } from '../lib/postKinds'
import { authorLabel, postScore, repliesFor, userById } from '../lib/selectors'
import type { Post } from '../lib/types'
import { useStore } from '../store/useStore'

function OwlScore({ post }: { post: Post }) {
  const { me, score } = useStore()
  const current = post.owlScore ?? 0
  if (me.role !== 'owl') {
    return post.owlScore === null ? null : (
      <span className="flex items-center gap-0.5 text-fish" title={`Owl score: ${post.owlScore}/5`}>
        {[1, 2, 3, 4, 5].map((n) => <FishIcon key={n} filled={n <= current} className="h-4 w-4" />)}
      </span>
    )
  }
  return (
    <span className="flex items-center gap-0.5 text-fish">
      <span className="mr-1 text-xs font-semibold text-bark/60">Owl score</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`Score ${n}`}
          onClick={() => score(post.id, n === post.owlScore ? null : n)}
          className="hover:scale-110"
        >
          <FishIcon filled={n <= current} className="h-5 w-5" />
        </button>
      ))}
    </span>
  )
}

function ModTools({ post, pinnable }: { post: Post; pinnable: boolean }) {
  const { me, pin, remove } = useStore()
  if (me.role !== 'owl') return null
  return (
    <span className="ml-auto flex gap-2 text-xs font-semibold">
      {pinnable && (
        <button type="button" onClick={() => pin(post.id)} className="text-river hover:underline">
          {post.pinned ? 'Unpin' : 'Pin'}
        </button>
      )}
      <button type="button" onClick={() => remove(post.id)} className="text-red-700 hover:underline">
        Delete
      </button>
    </span>
  )
}

export function PostPage() {
  const { postId } = useParams()
  const { state, me, reply } = useStore()
  const [body, setBody] = useState('')
  const [anon, setAnon] = useState(false)

  const q = state.posts.find((p) => p.id === postId && p.parentId === null && !p.deleted)
  if (!q) {
    return (
      <p>
        Post not found. <Link className="underline" to={`/c/${COURSE_ID}`}>Back to board</Link>
      </p>
    )
  }
  const isQuestion = q.kind === 'question'
  const canReply = isQuestion || q.kind === 'post'
  const answers = repliesFor(state, q.id).sort(
    (a, b) => postScore(state, b) - postScore(state, a) || (b.owlScore ?? 0) - (a.owlScore ?? 0),
  )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    reply(q.id, body.trim(), anon)
    setBody('')
    setAnon(false)
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link to={`/c/${COURSE_ID}`} className="text-sm font-semibold text-river hover:underline">← Back to board</Link>
      <article className={`mt-3 flex gap-3 rounded-2xl border p-5 shadow-sm ${q.kind === 'announcement' ? 'border-honey bg-honey/10' : 'border-sand bg-white'}`}>
        {q.kind !== 'announcement' && <VoteButtons post={q} />}
        <div className="min-w-0 flex-1">
          <span className={`rounded px-1.5 py-0.5 text-xs font-bold uppercase ${KIND_BADGE[q.kind]}`}>{KIND_LABEL[q.kind]}</span>
          <h1 className="mt-1 text-xl font-extrabold text-bark">{q.title}</h1>
          <p className="mt-2 whitespace-pre-wrap">{q.body}</p>
          <p className="mt-3 flex text-xs text-bark/60">
            <span>{authorLabel(state, q, me)} · {timeAgo(q.createdAt)}</span>
            <ModTools post={q} pinnable />
          </p>
        </div>
      </article>

      {canReply && (
        <>
      <h2 className="mb-2 mt-6 text-lg font-extrabold text-bark">
        {answers.length} {isQuestion ? 'answer' : 'comment'}{answers.length === 1 ? '' : 's'}
      </h2>
      <ul className="space-y-3">
        {answers.map((a) => (
          <li key={a.id} className="flex gap-3 rounded-2xl border border-sand bg-white p-4 shadow-sm">
            <VoteButtons post={a} />
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap">{a.body}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 text-xs text-bark/60">
                <span>
                  {authorLabel(state, a, me)}
                  {userById(state, a.authorId)?.role === 'owl' && !a.anonymous ? ' · Owl' : ''} · {timeAgo(a.createdAt)}
                </span>
                {a.kind === 'answer' && <OwlScore post={a} />}
                <ModTools post={a} pinnable={false} />
              </div>
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className="mt-5 space-y-3 rounded-2xl border border-sand bg-white p-4 shadow-sm">
        <h3 className="font-bold text-bark">{isQuestion ? 'Your answer' : 'Add a comment'}</h3>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={isQuestion ? 'Help a classmate and feed your bear' : 'Join the conversation'}
          rows={4}
          className="w-full rounded-lg border border-sand px-3 py-2 outline-none focus:border-honey"
        />
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
            Post anonymously
          </label>
          <button className="rounded-full bg-honey px-4 py-1.5 text-sm font-bold text-bark-dark hover:brightness-95">
            {isQuestion ? 'Post answer' : 'Post comment'}
          </button>
        </div>
      </form>
        </>
      )}
    </div>
  )
}
