import { bearTier, computeWeight, totalsFor } from './bear'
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

export function userStats(s: State, userId: string, viewer: User) {
  const totals = totalsFor(s.ledger, userId)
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
    asked: visible.filter((p) => p.kind === 'question').length,
    answered: visible.filter((p) => p.kind === 'answer').length,
  }
}
