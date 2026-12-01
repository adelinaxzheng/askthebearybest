import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, activeMultiplier, bearTier, totalsFor } from './bear'
import * as rules from './rules'
import { postScore } from './selectors'
import type { State } from './types'

const base = (): State => ({
  users: [
    { id: 'a', name: 'A', bearName: 'a', role: 'student' },
    { id: 'b', name: 'B', bearName: 'b', role: 'student' },
    { id: 'o', name: 'O', bearName: '', role: 'owl' },
  ],
  posts: [],
  votes: [],
  events: [],
  ledger: [],
  settings: DEFAULT_SETTINGS,
  nextId: 1,
})

describe('bear', () => {
  it('tier counts thresholds reached', () => {
    const t = DEFAULT_SETTINGS.bearTierThresholdsLbs
    expect(bearTier(0, t)).toBe(0)
    expect(bearTier(20, t)).toBe(1)
    expect(bearTier(10_000, t)).toBe(t.length)
  })
  it('overlapping events use the highest multiplier', () => {
    const events = [
      { id: '1', name: 'x', multiplier: 2, startsAt: 0, endsAt: 100 },
      { id: '2', name: 'y', multiplier: 3, startsAt: 0, endsAt: 100 },
    ]
    expect(activeMultiplier(events, 50)).toBe(3)
    expect(activeMultiplier(events, 100)).toBe(1)
  })
})

describe('earning rules', () => {
  it('asking earns berries, answering earns fish', () => {
    let s = rules.createPost(base(), 'a', 'question', 't', 'b', false, 0)
    s = rules.createReply(s, 'b', s.posts[0].id, 'x', false, 1)
    expect(totalsFor(s.ledger, 'a')).toEqual({ fish: 0, berries: 1 })
    expect(totalsFor(s.ledger, 'b')).toEqual({ fish: 1, berries: 0 })
  })
  it('self-votes are rejected', () => {
    let s = rules.createPost(base(), 'a', 'question', 't', 'b', false, 0)
    s = rules.castVote(s, 'a', s.posts[0].id, 1, 1)
    expect(s.votes).toHaveLength(0)
  })
  it('changing and retracting a vote nets to zero', () => {
    let s = rules.createPost(base(), 'a', 'question', 't', 'b', false, 0)
    s = rules.createReply(s, 'b', s.posts[0].id, 'x', false, 1)
    const ans = s.posts[1].id
    const before = totalsFor(s.ledger, 'b').fish
    s = { ...s, events: [{ id: 'e', name: 'e', multiplier: 2, startsAt: 5, endsAt: 10 }] }
    s = rules.castVote(s, 'a', ans, 1, 6) // +2 at 2x
    expect(totalsFor(s.ledger, 'b').fish).toBe(before + 2)
    s = rules.castVote(s, 'a', ans, 0, 20) // event over; reversal reuses 2x
    s = rules.castVote(s, 'a', ans, -1, 21)
    s = rules.castVote(s, 'a', ans, 0, 22)
    expect(totalsFor(s.ledger, 'b').fish).toBe(before)
  })
  it('downvotes floor the total at zero', () => {
    let s = rules.createPost(base(), 'a', 'question', 't', 'b', false, 0)
    s = rules.createReply(s, 'b', s.posts[0].id, 'x', false, 1)
    s = rules.castVote(s, 'a', s.posts[1].id, -1, 2)
    s = rules.castVote(s, 'o', s.posts[1].id, -1, 2)
    expect(totalsFor(s.ledger, 'b').fish).toBe(0)
  })
  it('owl re-score writes only the delta, and only owls can score', () => {
    let s = rules.createPost(base(), 'a', 'question', 't', 'b', false, 0)
    s = rules.createReply(s, 'b', s.posts[0].id, 'x', false, 1)
    const ans = s.posts[1].id
    expect(rules.setOwlScore(s, 'a', ans, 5, 2)).toBe(s)
    s = rules.setOwlScore(s, 'o', ans, 5, 2)
    s = rules.setOwlScore(s, 'o', ans, 3, 3)
    expect(totalsFor(s.ledger, 'b').fish).toBe(1 + 3)
  })
})

describe('post types', () => {
  it('only owls can post announcements, which start pinned and take no replies or votes', () => {
    const s0 = base()
    expect(rules.createPost(s0, 'a', 'announcement', 't', 'b', false, 0)).toBe(s0)
    let s = rules.createPost(s0, 'o', 'announcement', 't', 'b', true, 0)
    expect(s.posts[0]).toMatchObject({ kind: 'announcement', pinned: true, anonymous: false })
    expect(rules.createReply(s, 'a', s.posts[0].id, 'x', false, 1)).toBe(s)
    s = rules.castVote(s, 'a', s.posts[0].id, 1, 1)
    expect(s.votes).toHaveLength(0)
    expect(s.ledger).toHaveLength(0)
  })
  it('general posts and their comments earn no food, even when voted on', () => {
    let s = rules.createPost(base(), 'a', 'post', 't', 'b', false, 0)
    s = rules.createReply(s, 'b', s.posts[0].id, 'hi', false, 1)
    expect(s.posts[1].kind).toBe('comment')
    s = rules.castVote(s, 'b', s.posts[0].id, 1, 2)
    s = rules.castVote(s, 'a', s.posts[1].id, 1, 2)
    expect(s.votes).toHaveLength(2)
    expect(s.ledger).toHaveLength(0)
  })
  it('owls can pin any top-level thread', () => {
    let s = rules.createPost(base(), 'a', 'post', 't', 'b', false, 0)
    s = rules.togglePin(s, 'o', s.posts[0].id)
    expect(s.posts[0].pinned).toBe(true)
  })
})

describe('voting steps', () => {
  const withQuestion = () => rules.createPost(base(), 'a', 'question', 't', 'b', false, 0)

  it('a voter moves one step at a time and cannot jump from +1 to -1', () => {
    let s = withQuestion()
    const q = s.posts[0].id
    s = rules.castVote(s, 'b', q, 1, 1)
    expect(postScore(s, s.posts[0])).toBe(2) // 1 implicit + 1
    expect(rules.castVote(s, 'b', q, -1, 2)).toBe(s) // jump rejected
    expect(rules.castVote(s, 'b', q, 1, 2)).toBe(s) // no second +1
    s = rules.castVote(s, 'b', q, 0, 2) // ▼ from +1 -> 0
    expect(postScore(s, s.posts[0])).toBe(1)
    s = rules.castVote(s, 'b', q, -1, 3) // ▼ again -> -1
    expect(postScore(s, s.posts[0])).toBe(0)
    expect(rules.castVote(s, 'b', q, -1, 4)).toBe(s) // no second -1
  })

  it('the score keeps growing past 2 as more people upvote', () => {
    const users = [...base().users, { id: 'c', name: 'C', bearName: 'c', role: 'student' as const }, { id: 'd', name: 'D', bearName: 'd', role: 'student' as const }]
    let s = rules.createPost({ ...base(), users }, 'a', 'question', 't', 'b', false, 0)
    const q = s.posts[0].id
    for (const voter of ['b', 'c', 'd', 'o']) s = rules.castVote(s, voter, q, 1, 1)
    expect(postScore(s, s.posts[0])).toBe(5)
    s = rules.castVote(s, 'o', q, 0, 2)
    expect(postScore(s, s.posts[0])).toBe(4)
  })
})
