import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, activeMultiplier, bearTier, totalsFor } from './bear'
import * as rules from './rules'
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
    let s = rules.createQuestion(base(), 'a', 't', 'b', false, 0)
    s = rules.createAnswer(s, 'b', s.posts[0].id, 'x', false, 1)
    expect(totalsFor(s.ledger, 'a')).toEqual({ fish: 0, berries: 1 })
    expect(totalsFor(s.ledger, 'b')).toEqual({ fish: 1, berries: 0 })
  })
  it('self-votes are rejected', () => {
    let s = rules.createQuestion(base(), 'a', 't', 'b', false, 0)
    s = rules.castVote(s, 'a', s.posts[0].id, 1, 1)
    expect(s.votes).toHaveLength(0)
  })
  it('changing and retracting a vote nets to zero', () => {
    let s = rules.createQuestion(base(), 'a', 't', 'b', false, 0)
    s = rules.createAnswer(s, 'b', s.posts[0].id, 'x', false, 1)
    const ans = s.posts[1].id
    const before = totalsFor(s.ledger, 'b').fish
    s = { ...s, events: [{ id: 'e', name: 'e', multiplier: 2, startsAt: 5, endsAt: 10 }] }
    s = rules.castVote(s, 'a', ans, 1, 6) // +2 at 2x
    expect(totalsFor(s.ledger, 'b').fish).toBe(before + 2)
    s = rules.castVote(s, 'a', ans, -1, 20) // event over; reversal reuses 2x
    s = rules.castVote(s, 'a', ans, 0, 21)
    expect(totalsFor(s.ledger, 'b').fish).toBe(before)
  })
  it('downvotes floor the total at zero', () => {
    let s = rules.createQuestion(base(), 'a', 't', 'b', false, 0)
    s = rules.createAnswer(s, 'b', s.posts[0].id, 'x', false, 1)
    s = rules.castVote(s, 'a', s.posts[1].id, -1, 2)
    s = rules.castVote(s, 'o', s.posts[1].id, -1, 2)
    expect(totalsFor(s.ledger, 'b').fish).toBe(0)
  })
  it('owl re-score writes only the delta, and only owls can score', () => {
    let s = rules.createQuestion(base(), 'a', 't', 'b', false, 0)
    s = rules.createAnswer(s, 'b', s.posts[0].id, 'x', false, 1)
    const ans = s.posts[1].id
    expect(rules.setOwlScore(s, 'a', ans, 5, 2)).toBe(s)
    s = rules.setOwlScore(s, 'o', ans, 5, 2)
    s = rules.setOwlScore(s, 'o', ans, 3, 3)
    expect(totalsFor(s.ledger, 'b').fish).toBe(1 + 3)
  })
})
