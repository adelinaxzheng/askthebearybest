import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FishIcon } from '../components/icons'
import { VoteButtons } from '../components/VoteButtons'
import { timeAgo } from '../lib/format'
import { earnedForPosting } from '../lib/bear'
import { AuthorTag } from '../components/AuthorTag'
import { useFoodPop } from '../components/useFoodPop'
import { KIND_BADGE, KIND_LABEL, replyPrompt } from '../lib/postKinds'
import { authorLabel, postScore, repliesFor, sectionName, userById } from '../lib/selectors'
import type { Post } from '../lib/types'
import { useStore } from '../store/useStore'

function OwlScore({ post }: { post: Post }) {
  const { state, me, score } = useStore()
  const current = post.owlScore ?? 0
  if (me.role !== 'owl') {
    return post.owlScore === null ? null : (
      <span className="flex items-center gap-0.5 text-fish" title={`Owl score: ${post.owlScore}/5`}>
        {[1, 2, 3, 4, 5].map((n) => <FishIcon key={n} filled={n <= current} className="h-4 w-4" />)}
      </span>
    )
  }
  // Owls (TAs and professors) don't score each other's answers.
  if (userById(state, post.authorId)?.role === 'owl') {
    return <span className="text-xs italic text-bark/50">Owl answers aren't scored</span>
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

/** Small inline composer for replying to an answer or comment. */
function ReplyForm({ parentId, label, onDone }: { parentId: string; label: string; onDone: () => void }) {
  const { reply } = useStore()
  const [body, setBody] = useState('')
  const [anon, setAnon] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    reply(parentId, body.trim(), anon)
    onDone()
  }
  return (
    <form onSubmit={submit} className="mt-3 space-y-2 rounded-xl bg-cream p-3">
      <textarea
        id={`reply-${parentId}`}
        aria-label={label}
        autoFocus
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={label}
        rows={2}
        className="w-full rounded-lg border border-sand bg-white px-3 py-2 text-sm outline-none focus:border-honey"
      />
      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
          Anonymous
        </label>
        <span className="flex gap-2">
          <button type="button" onClick={onDone} className="rounded-full px-3 py-1 text-xs font-semibold text-bark hover:bg-sand">
            Cancel
          </button>
          <button className="rounded-full bg-honey px-3 py-1 text-xs font-bold text-bark-dark hover:brightness-95">Post reply</button>
        </span>
      </div>
    </form>
  )
}

/** An answer (under a question) or comment (under a general post), with its replies. */
function ThreadItem({ post }: { post: Post }) {
  const { state, me } = useStore()
  const [replying, setReplying] = useState<string | null>(null) // label of who we're replying to
  const replies = repliesFor(state, post.id).sort((a, b) => a.createdAt - b.createdAt)
  const authorIsOwl = userById(state, post.authorId)?.role === 'owl' && !post.anonymous

  const replyButton = (who: string) => (
    <button type="button" onClick={() => setReplying(who)} className="font-semibold text-river hover:underline">
      Reply
    </button>
  )

  return (
    <li className="rounded-2xl border border-sand bg-white p-4 shadow-sm">
      <div className="flex gap-3">
        <VoteButtons post={post} />
        <div className="min-w-0 flex-1">
          <p className="whitespace-pre-wrap">{post.body}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-bark/60">
            <span>
              <AuthorTag post={post} size={32} />
              {authorIsOwl ? ' · Owl' : ''} · {timeAgo(post.createdAt)}
            </span>
            {post.kind === 'answer' && <OwlScore post={post} />}
            {replyButton(authorLabel(state, post, me))}
            <ModTools post={post} pinnable={false} />
          </div>
        </div>
      </div>

      {replies.length > 0 && (
        <ul className="ml-12 mt-3 space-y-2 border-l-2 border-sand pl-3">
          {replies.map((r) => (
            <li key={r.id} className="text-sm">
              <p className="whitespace-pre-wrap">{r.body}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-bark/60">
                <span>
                  <AuthorTag post={r} size={26} />
                  {userById(state, r.authorId)?.role === 'owl' && !r.anonymous ? ' · Owl' : ''} · {timeAgo(r.createdAt)}
                </span>
                {replyButton(authorLabel(state, r, me))}
                <ModTools post={r} pinnable={false} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {replying !== null && (
        <div className="ml-12">
          <ReplyForm parentId={post.id} label={`Reply to ${replying}`} onDone={() => setReplying(null)} />
        </div>
      )}
    </li>
  )
}

/** Keyed by post id so edit/reply drafts reset when you pick another post in the list. */
export function PostPage() {
  const { postId = '' } = useParams()
  return <PostDetail key={postId} postId={postId} />
}

function PostDetail({ postId }: { postId: string }) {
  const { state, me, base, reply, edit, setSection } = useStore()
  const { announce } = useFoodPop()
  const [body, setBody] = useState('')
  const [anon, setAnon] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editBody, setEditBody] = useState('')

  const q = state.posts.find((p) => p.id === postId && p.parentId === null && !p.deleted)
  if (!q) {
    return (
      <p>
        This post isn't available anymore. <Link className="underline" to={base}>Back to posts</Link>
      </p>
    )
  }
  const isQuestion = q.kind === 'question'
  const canReply = isQuestion || q.kind === 'post'
  const ownThread = q.authorId === me.id
  const answers = repliesFor(state, q.id).sort(
    (a, b) => postScore(state, b) - postScore(state, a) || (b.owlScore ?? 0) - (a.owlScore ?? 0) || a.createdAt - b.createdAt,
  )
  const prompt = canReply ? replyPrompt({ kind: isQuestion ? 'question' : 'post', ownThread, isOwl: me.role === 'owl' }) : null

  const startEdit = () => {
    setEditTitle(q.title ?? '')
    setEditBody(q.body)
    setEditing(true)
  }
  const saveEdit = (e: FormEvent) => {
    e.preventDefault()
    edit(q.id, editBody, editTitle)
    setEditing(false)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    if (isQuestion && !ownThread) announce(earnedForPosting(state, 'answer', Date.now())) // answering your own question earns nothing
    reply(q.id, body.trim(), anon)
    setBody('')
    setAnon(false)
  }

  return (
    <div className="w-full">
      <Link to={base} className="text-sm font-semibold text-river hover:underline md:hidden">← Back to posts</Link>
      <article
        className={`mt-3 md:mt-0 flex gap-3 rounded-2xl border p-5 shadow-sm ${
          q.kind === 'announcement' ? 'border-honey bg-honey/10' : 'border-sand bg-white'
        }`}
      >
        {q.kind !== 'announcement' && <VoteButtons post={q} />}
        <div className="min-w-0 flex-1">
          <span className={`rounded px-1.5 py-0.5 text-xs font-bold uppercase ${KIND_BADGE[q.kind]}`}>{KIND_LABEL[q.kind]}</span>
          {sectionName(state, q.sectionId) && (
            <span className="ml-2 rounded-full bg-river/10 px-2 py-0.5 text-xs font-bold text-river">{sectionName(state, q.sectionId)}</span>
          )}
          {editing ? (
            <form onSubmit={saveEdit} className="mt-2 space-y-2">
              <input
                id="edit-title"
                aria-label="Title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-lg border border-sand px-3 py-2 font-bold outline-none focus:border-honey"
              />
              <textarea
                id="edit-body"
                aria-label="Details"
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                rows={5}
                className="w-full rounded-lg border border-sand px-3 py-2 outline-none focus:border-honey"
              />
              <div className="flex gap-2">
                <button className="rounded-full bg-honey px-4 py-1.5 text-sm font-bold text-bark-dark hover:brightness-95">Save changes</button>
                <button type="button" onClick={() => setEditing(false)} className="rounded-full px-4 py-1.5 text-sm font-semibold text-bark hover:bg-sand">
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <h1 className="mt-1 text-xl font-extrabold text-bark">{q.title}</h1>
              {q.body && <p className="mt-2 whitespace-pre-wrap">{q.body}</p>}
            </>
          )}
          <p className="mt-3 flex flex-wrap items-center gap-x-3 text-xs text-bark/60">
            <span>
              <AuthorTag post={q} size={36} /> · {timeAgo(q.createdAt)}
              {q.editedAt ? ' · edited' : ''}
            </span>
            {ownThread && !editing && (
              <button type="button" onClick={startEdit} className="font-semibold text-river hover:underline">
                Edit
              </button>
            )}
            {(ownThread || me.role === 'owl') && state.sections.length > 0 && (
              <label className="flex items-center gap-1">
                Section
                <select
                  id="thread-section"
                  value={q.sectionId ?? ''}
                  onChange={(e) => setSection(q.id, e.target.value || null)}
                  className="rounded-md border border-sand bg-white px-1.5 py-0.5 text-xs text-bark-dark"
                >
                  <option value="">None</option>
                  {state.sections.map((sec) => (
                    <option key={sec.id} value={sec.id}>{sec.name}</option>
                  ))}
                </select>
              </label>
            )}
            <ModTools post={q} pinnable />
          </p>
        </div>
      </article>

      {canReply && prompt && (
        <>
          <h2 className="mb-2 mt-6 text-lg font-extrabold text-bark">
            {answers.length} {isQuestion ? 'answer' : 'comment'}
            {answers.length === 1 ? '' : 's'}
          </h2>
          <ul className="space-y-3">
            {answers.map((a) => (
              <ThreadItem key={a.id} post={a} />
            ))}
          </ul>

          <form onSubmit={submit} className="mt-5 space-y-3 rounded-2xl border border-sand bg-white p-4 shadow-sm">
            <h3 className="font-bold text-bark">{prompt.title}</h3>
            <textarea
              id="reply-box"
              aria-label={prompt.title}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={prompt.placeholder}
              rows={4}
              className="w-full rounded-lg border border-sand px-3 py-2 outline-none focus:border-honey"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
                Post anonymously
              </label>
              <span className="flex gap-2">
                {ownThread && !editing && (
                  <button type="button" onClick={startEdit} className="rounded-full border border-bark/30 px-4 py-1.5 text-sm font-bold text-bark hover:bg-sand">
                    Revise {prompt.noun}
                  </button>
                )}
                <button className="rounded-full bg-honey px-4 py-1.5 text-sm font-bold text-bark-dark hover:brightness-95">
                  {isQuestion ? 'Post answer' : 'Post comment'}
                </button>
              </span>
            </div>
          </form>
        </>
      )}
    </div>
  )
}
