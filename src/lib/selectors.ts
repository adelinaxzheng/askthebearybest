import { bearTier, computeWeight, owlLevel, pantryOf } from './bear'
import type { Post, State, User } from './types'

export const userById = (s: State, id: string): User | undefined =>
  s.users.find((u) => u.id === id)

export function postScore(s: State, post: Post): number {
  const sum = s.votes.filter((v) => v.postId === post.id).reduce((a, v) => a + v.value, 0)
  // The asker's implicit self-upvote.
  return post.kind === 'question' ? 1 + sum : sum
}

export const sectionName = (s: State, id: string | null | undefined): string | null =>
  (id ? s.sections.find((x) => x.id === id)?.name : null) ?? null

export const myVote = (s: State, postId: string, userId: string): 1 | -1 | 0 =>
  s.votes.find((v) => v.postId === postId && v.voterId === userId)?.value ?? 0

/** Answers (under a question) or comments (under a general post). */
export const repliesFor = (s: State, parentId: string): Post[] =>
  s.posts.filter((p) => p.parentId === parentId && !p.deleted)

/** Author as seen by `viewer`: anonymous posts are masked for non-owl, non-author viewers. */
export function authorLabel(s: State, post: Post, viewer: User): string {
  const author = userById(s, post.authorId)
  const name = author?.name ?? 'Unknown'
  if (!post.anonymous) return name
  if (viewer.role === 'owl') return `Anonymous (${name})`
  return viewer.id === post.authorId ? 'Anonymous (you)' : 'Anonymous Bear'
}

/** Answers an owl has given to other people's questions (what owl levels are earned from). */
export function owlAnswersOf(s: State, userId: string): number {
  if (s.owlAnswers) return s.owlAnswers[userId] ?? 0
  return s.posts.filter((p) => {
    if (p.kind !== 'answer' || p.deleted || p.authorId !== userId) return false
    const q = s.posts.find((x) => x.id === p.parentId)
    return !!q && !q.deleted && q.authorId !== userId
  }).length
}

export function owlProgress(s: State, userId: string) {
  const answers = owlAnswersOf(s, userId)
  const per = Math.max(1, s.settings.answersPerOwlLevel)
  const level = owlLevel(answers, per)
  const maxed = level >= 9
  return { answers, level, maxed, toNext: maxed ? 0 : per - (answers % per), intoLevel: maxed ? per : answers % per, per }
}

/**
 * A student's stats. Weight comes from the food they have FED their bear (fish and berries here
 * are fed totals); `pantry` is earned food they haven't fed yet.
 */
export function userStats(s: State, userId: string, viewer: User) {
  const totals = s.fed[userId] ?? { fish: 0, berries: 0 }
  const weight = computeWeight(totals, s.settings)
  const tier = bearTier(weight, s.settings.bearTierThresholdsLbs)
  const canSeeAnon = viewer.role === 'owl' || viewer.id === userId
  const visible = s.posts.filter(
    (p) => p.authorId === userId && !p.deleted && (canSeeAnon || !p.anonymous),
  )
  return {
    ...totals,
    weight,
    tier,
    pantry: pantryOf(s.ledger, s.fed, userId),
    asked: visible.filter((p) => p.kind === 'question').length,
    answered: visible.filter((p) => p.kind === 'answer').length,
  }
}

/** A student's bear size (tier) from the food they have FED it. Cheap enough to call once per feed row. */
export function bearTierOf(s: State, userId: string): number {
  const fed = s.fed[userId] ?? { fish: 0, berries: 0 }
  return bearTier(computeWeight(fed, s.settings), s.settings.bearTierThresholdsLbs)
}

export type AuthorBadge =
  | { kind: 'bear'; tier: number }
  | { kind: 'owl'; level: number }
  | { kind: 'hidden' } // someone else's anonymous post: a plain grey bear that says nothing
  | null

/**
 * The little picture shown next to an author's name: their bear (sized by weight class) for a
 * student, their owl for a TA or professor. On someone else's anonymous post it is a plain grey
 * bear instead, because the real one's size would give the author away. Authors see their own
 * picture on their own anonymous posts, and so do owls (who see every name).
 */
export function authorBadge(s: State, post: Post, viewer: User): AuthorBadge {
  if (post.anonymous && viewer.role !== 'owl' && viewer.id !== post.authorId) return { kind: 'hidden' }
  const author = userById(s, post.authorId)
  if (!author) return null
  return author.role === 'owl'
    ? { kind: 'owl', level: owlLevel(owlAnswersOf(s, author.id), s.settings.answersPerOwlLevel) }
    : { kind: 'bear', tier: bearTierOf(s, author.id) }
}

export interface LeaderboardRow {
  userId: string
  name: string
  bearName: string
  weight: number
  tier: number
  /** Competition ranking: equal weights share a rank (1, 2, 2, 4). */
  rank: number
}

/** Students only (owls have no bears), heaviest bear first; ties broken by name. */
export function leaderboard(s: State, viewer: User): LeaderboardRow[] {
  const rows = s.users
    .filter((u) => u.role === 'student')
    .map((u) => {
      const stats = userStats(s, u.id, viewer)
      return { userId: u.id, name: u.name, bearName: u.bearName, weight: stats.weight, tier: stats.tier, rank: 0 }
    })
    .sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name))
  const ranked: LeaderboardRow[] = []
  rows.forEach((r, i) => {
    const prev = ranked[i - 1]
    ranked.push({ ...r, rank: prev && prev.weight === r.weight ? prev.rank : i + 1 })
  })
  return ranked
}
