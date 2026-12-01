import { activeMultiplier } from './bear'
import type { LedgerEntry, Post, State } from './types'

type NewEntry = Omit<LedgerEntry, 'id'>

function pushLedger(s: State, e: NewEntry): State {
  return {
    ...s,
    nextId: s.nextId + 1,
    ledger: [...s.ledger, { ...e, id: `l${s.nextId}` }],
  }
}

const isOwl = (s: State, userId: string) => s.users.find((u) => u.id === userId)?.role === 'owl'

export function createQuestion(
  s: State,
  authorId: string,
  title: string,
  body: string,
  anonymous: boolean,
  now: number,
): State {
  const id = `p${s.nextId}`
  const post: Post = {
    id,
    kind: 'question',
    parentId: null,
    authorId,
    title,
    body,
    anonymous,
    pinned: false,
    owlScore: null,
    deleted: false,
    createdAt: now,
  }
  const m = activeMultiplier(s.events, now)
  return pushLedger(
    { ...s, nextId: s.nextId + 1, posts: [...s.posts, post] },
    {
      userId: authorId,
      currency: 'berry',
      source: 'post_question',
      amount: s.settings.berriesPerQuestion * m,
      multiplier: m,
      postId: id,
      createdAt: now,
    },
  )
}

export function createAnswer(
  s: State,
  authorId: string,
  parentId: string,
  body: string,
  anonymous: boolean,
  now: number,
): State {
  const parent = s.posts.find((p) => p.id === parentId)
  if (!parent || parent.kind !== 'question' || parent.deleted) return s
  const id = `p${s.nextId}`
  const post: Post = {
    id,
    kind: 'answer',
    parentId,
    authorId,
    body,
    anonymous,
    pinned: false,
    owlScore: null,
    deleted: false,
    createdAt: now,
  }
  const m = activeMultiplier(s.events, now)
  return pushLedger(
    { ...s, nextId: s.nextId + 1, posts: [...s.posts, post] },
    {
      userId: authorId,
      currency: 'fish',
      source: 'post_answer',
      amount: s.settings.fishPerAnswer * m,
      multiplier: m,
      postId: id,
      createdAt: now,
    },
  )
}

/** value 0 removes the vote. Changing/removing writes a compensating ledger row. */
export function castVote(
  s: State,
  voterId: string,
  postId: string,
  value: 1 | -1 | 0,
  now: number,
): State {
  const post = s.posts.find((p) => p.id === postId)
  if (!post || post.deleted || post.authorId === voterId) return s
  const prev = s.votes.find((v) => v.postId === postId && v.voterId === voterId)?.value ?? 0
  if (prev === value) return s

  const votes = s.votes.filter((v) => !(v.postId === postId && v.voterId === voterId))
  if (value !== 0) votes.push({ postId, voterId, value })

  const unit =
    post.kind === 'question'
      ? s.settings.berriesPerQuestionUpvote
      : s.settings.fishPerAnswerUpvote
  // Reversals reuse the original multiplier so they net to zero.
  const lastRow = [...s.ledger]
    .reverse()
    .find((e) => e.source === 'vote' && e.postId === postId && e.voterId === voterId)
  const m = prev === 0 ? activeMultiplier(s.events, now) : (lastRow?.multiplier ?? 1)

  return pushLedger(
    { ...s, votes },
    {
      userId: post.authorId,
      currency: post.kind === 'question' ? 'berry' : 'fish',
      source: 'vote',
      amount: (value - prev) * unit * m,
      multiplier: m,
      postId,
      voterId,
      createdAt: now,
    },
  )
}

/** Owl base score 0-5 on an answer. Only the delta is written to the ledger. */
export function setOwlScore(
  s: State,
  owlId: string,
  answerId: string,
  score: number | null,
  now: number,
): State {
  const post = s.posts.find((p) => p.id === answerId)
  if (!isOwl(s, owlId) || !post || post.kind !== 'answer' || post.deleted) return s
  if (score !== null && (score < 0 || score > 5 || !Number.isInteger(score))) return s
  const delta = (score ?? 0) - (post.owlScore ?? 0)
  const next: State = {
    ...s,
    posts: s.posts.map((p) => (p.id === answerId ? { ...p, owlScore: score } : p)),
  }
  if (delta === 0) return next
  const m = activeMultiplier(s.events, now)
  return pushLedger(next, {
    userId: post.authorId,
    currency: 'fish',
    source: 'owl_score',
    amount: delta * m,
    multiplier: m,
    postId: answerId,
    createdAt: now,
  })
}

export function togglePin(s: State, owlId: string, postId: string): State {
  if (!isOwl(s, owlId)) return s
  return {
    ...s,
    posts: s.posts.map((p) =>
      p.id === postId && p.kind === 'question' ? { ...p, pinned: !p.pinned } : p,
    ),
  }
}

/** Soft delete only. Food already earned is kept (known prototype simplification). */
export function deletePost(s: State, owlId: string, postId: string): State {
  if (!isOwl(s, owlId)) return s
  return {
    ...s,
    posts: s.posts.map((p) =>
      p.id === postId || p.parentId === postId ? { ...p, deleted: true } : p,
    ),
  }
}

export function addEvent(
  s: State,
  owlId: string,
  name: string,
  multiplier: number,
  startsAt: number,
  endsAt: number,
): State {
  if (!isOwl(s, owlId) || multiplier < 1 || endsAt <= startsAt) return s
  return {
    ...s,
    nextId: s.nextId + 1,
    events: [...s.events, { id: `e${s.nextId}`, name, multiplier, startsAt, endsAt }],
  }
}

export function removeEvent(s: State, owlId: string, eventId: string): State {
  if (!isOwl(s, owlId)) return s
  return { ...s, events: s.events.filter((e) => e.id !== eventId) }
}
