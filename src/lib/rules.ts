import { activeMultiplier, pantryOf } from './bear'
import type { LedgerEntry, Post, State, TopLevelKind } from './types'

type NewEntry = Omit<LedgerEntry, 'id'>

function pushLedger(s: State, e: NewEntry): State {
  return {
    ...s,
    nextId: s.nextId + 1,
    ledger: [...s.ledger, { ...e, id: `l${s.nextId}` }],
  }
}

const isOwl = (s: State, userId: string) => s.users.find((u) => u.id === userId)?.role === 'owl'

/**
 * Start a thread. Questions and general posts earn berries; announcements earn nothing.
 * Announcements are owl-only, never anonymous, and start pinned.
 */
export function createPost(
  s: State,
  authorId: string,
  kind: TopLevelKind,
  title: string,
  body: string,
  anonymous: boolean,
  now: number,
  sectionId: string | null = null,
): State {
  if (kind === 'announcement' && !isOwl(s, authorId)) return s
  const id = `p${s.nextId}`
  const post: Post = {
    id,
    kind,
    parentId: null,
    authorId,
    title,
    body,
    anonymous: kind === 'announcement' ? false : anonymous,
    pinned: kind === 'announcement',
    owlScore: null,
    deleted: false,
    createdAt: now,
    sectionId: s.sections.some((x) => x.id === sectionId) ? sectionId : null,
  }
  const next: State = { ...s, nextId: s.nextId + 1, posts: [...s.posts, post] }
  if (kind === 'announcement') return next // announcements earn nothing
  const m = activeMultiplier(s.events, now)
  return pushLedger(next, {
    userId: authorId,
    currency: 'berry',
    source: 'post_question',
    amount: (kind === 'question' ? s.settings.berriesPerQuestion : s.settings.berriesPerPost) * m,
    multiplier: m,
    postId: id,
    createdAt: now,
  })
}

/**
 * Reply to something. Under a question it is an answer (earns fish, except when you
 * answer your own question); under a general post it is a comment; under an answer
 * or comment it is a reply. Replies and comments earn no food. Announcements and
 * replies take no further replies (threads are one level deep).
 */
export function createReply(
  s: State,
  authorId: string,
  parentId: string,
  body: string,
  anonymous: boolean,
  now: number,
): State {
  const parent = s.posts.find((p) => p.id === parentId)
  if (!parent || parent.deleted) return s
  const kind =
    parent.kind === 'question'
      ? 'answer'
      : parent.kind === 'post'
        ? 'comment'
        : parent.kind === 'answer' || parent.kind === 'comment'
          ? 'reply'
          : null
  if (kind === null) return s
  const id = `p${s.nextId}`
  const post: Post = {
    id,
    kind,
    parentId,
    authorId,
    body,
    anonymous,
    pinned: false,
    owlScore: null,
    deleted: false,
    createdAt: now,
  }
  const next: State = { ...s, nextId: s.nextId + 1, posts: [...s.posts, post] }
  // No fish for answering your own question (it would be free food).
  if (kind !== 'answer' || parent.authorId === authorId) return next
  const m = activeMultiplier(s.events, now)
  return pushLedger(next, {
    userId: authorId,
    currency: 'fish',
    source: 'post_answer',
    amount: s.settings.fishPerAnswer * m,
    multiplier: m,
    postId: id,
    createdAt: now,
  })
}

/** Authors can revise their own posts. Title only applies to top-level threads. */
export function editPost(
  s: State,
  userId: string,
  postId: string,
  body: string,
  title: string | undefined,
  now: number,
): State {
  const post = s.posts.find((p) => p.id === postId)
  if (!post || post.deleted || post.authorId !== userId) return s
  const topLevel = post.parentId === null
  if (!topLevel && !body.trim()) return s // a top-level post may lose its body, a reply may not
  if (topLevel && title !== undefined && !title.trim()) return s
  return {
    ...s,
    posts: s.posts.map((p) =>
      p.id === postId
        ? { ...p, body: body.trim(), title: topLevel && title !== undefined ? title.trim() : p.title, editedAt: now }
        : p,
    ),
  }
}

/**
 * A voter's own vote is -1, 0 or +1 and changes one step at a time (so ▲ always adds 1
 * to the score and ▼ always subtracts 1). Each change writes a compensating ledger row.
 */
export function castVote(
  s: State,
  voterId: string,
  postId: string,
  value: 1 | -1 | 0,
  now: number,
): State {
  const post = s.posts.find((p) => p.id === postId)
  if (!post || post.deleted || post.authorId === voterId || post.kind === 'announcement' || post.kind === 'reply') return s
  const prev = s.votes.find((v) => v.postId === postId && v.voterId === voterId)?.value ?? 0
  // Each click moves the viewer's vote by exactly one step: -1 <-> 0 <-> +1.
  if (Math.abs(value - prev) !== 1) return s

  const votes = s.votes.filter((v) => !(v.postId === postId && v.voterId === voterId))
  if (value !== 0) votes.push({ postId, voterId, value })
  // General posts and comments can be voted on (for sorting) but never earn food. Replies take no votes.
  if (post.kind !== 'question' && post.kind !== 'answer') return { ...s, votes }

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
  // Owls (TAs and professors) can't score another owl's answer.
  if (isOwl(s, post.authorId)) return s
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
      p.id === postId && p.parentId === null ? { ...p, pinned: !p.pinned } : p,
    ),
  }
}

/** Soft delete only. Food already earned is kept (known prototype simplification). */
export function deletePost(s: State, owlId: string, postId: string): State {
  if (!isOwl(s, owlId)) return s
  const doomed = new Set([postId])
  for (let grew = true; grew; ) {
    grew = false
    for (const p of s.posts) {
      if (p.parentId && doomed.has(p.parentId) && !doomed.has(p.id)) {
        doomed.add(p.id)
        grew = true
      }
    }
  }
  return { ...s, posts: s.posts.map((p) => (doomed.has(p.id) ? { ...p, deleted: true } : p)) }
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

// ---- Sections (owl-managed tags for top-level threads) ----

const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ')
const nameTaken = (s: State, name: string, exceptId?: string) =>
  s.sections.some((x) => x.id !== exceptId && x.name.toLowerCase() === name.toLowerCase())

export function addSection(s: State, owlId: string, name: string): State {
  const n = cleanName(name)
  if (!isOwl(s, owlId) || !n || nameTaken(s, n)) return s
  return { ...s, nextId: s.nextId + 1, sections: [...s.sections, { id: `s${s.nextId}`, name: n }] }
}

export function renameSection(s: State, owlId: string, sectionId: string, name: string): State {
  const n = cleanName(name)
  if (!isOwl(s, owlId) || !n || nameTaken(s, n, sectionId)) return s
  return { ...s, sections: s.sections.map((x) => (x.id === sectionId ? { ...x, name: n } : x)) }
}

/** Deleting a section untags its threads; it never deletes them. */
export function deleteSection(s: State, owlId: string, sectionId: string): State {
  if (!isOwl(s, owlId)) return s
  return {
    ...s,
    sections: s.sections.filter((x) => x.id !== sectionId),
    posts: s.posts.map((p) => (p.sectionId === sectionId ? { ...p, sectionId: null } : p)),
  }
}

/** Tag (or untag with null) a top-level thread. Allowed for its author or any owl. */
export function setPostSection(s: State, userId: string, postId: string, sectionId: string | null): State {
  const post = s.posts.find((p) => p.id === postId)
  if (!post || post.deleted || post.parentId !== null) return s
  if (post.authorId !== userId && !isOwl(s, userId)) return s
  if (sectionId !== null && !s.sections.some((x) => x.id === sectionId)) return s
  return { ...s, posts: s.posts.map((p) => (p.id === postId ? { ...p, sectionId } : p)) }
}

// ---- Feeding (earned food sits in the pantry; weight is what you have fed your bear) ----

export type FeedWhat = 'fish' | 'berry' | 'all'

/** Feed one fish, one berry, or everything in the pantry. Feeding is permanent. */
export function feedBear(s: State, userId: string, what: FeedWhat): State {
  const user = s.users.find((u) => u.id === userId)
  if (!user || user.role !== 'student') return s
  const pantry = pantryOf(s.ledger, s.fed, userId)
  const fish = what === 'fish' ? (pantry.fish >= 1 ? 1 : 0) : what === 'all' ? pantry.fish : 0
  const berries = what === 'berry' ? (pantry.berries >= 1 ? 1 : 0) : what === 'all' ? pantry.berries : 0
  if (fish <= 0 && berries <= 0) return s
  const cur = s.fed[userId] ?? { fish: 0, berries: 0 }
  return { ...s, fed: { ...s.fed, [userId]: { fish: cur.fish + fish, berries: cur.berries + berries } } }
}
