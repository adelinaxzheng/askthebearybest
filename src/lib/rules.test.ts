import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, activeMultiplier, bearTier, totalsFor } from './bear'
import * as rules from './rules'
import { leaderboard, postScore } from './selectors'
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
  sections: [],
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

describe('replies, revising and owl scoring', () => {
  const q = () => rules.createPost(base(), 'a', 'question', 't', 'b', false, 0)

  it('replying to an answer or comment creates a reply that earns nothing, one level deep', () => {
    let s = rules.createReply(q(), 'b', 'p1', 'ans', false, 1)
    const answerId = s.posts[1].id
    const fishAfterAnswer = totalsFor(s.ledger, 'b').fish
    s = rules.createReply(s, 'a', answerId, 'thanks! follow-up?', false, 2)
    expect(s.posts[2]).toMatchObject({ kind: 'reply', parentId: answerId })
    expect(totalsFor(s.ledger, 'a').fish).toBe(0)
    expect(totalsFor(s.ledger, 'b').fish).toBe(fishAfterAnswer)
    expect(rules.createReply(s, 'b', s.posts[2].id, 'nested', false, 3)).toBe(s) // no reply to a reply
    expect(rules.castVote(s, 'b', s.posts[2].id, 1, 3)).toBe(s) // no votes on replies
  })

  it('answering your own question earns no fish', () => {
    const s = rules.createReply(q(), 'a', 'p1', 'I figured it out', false, 1)
    expect(s.posts[1].kind).toBe('answer')
    expect(totalsFor(s.ledger, 'a').fish).toBe(0)
  })

  it('only the author can revise, and edits are stamped', () => {
    const s0 = q()
    expect(rules.editPost(s0, 'b', 'p1', 'hax', 'hax', 5)).toBe(s0)
    expect(rules.editPost(s0, 'a', 'p1', '   ', undefined, 5)).toBe(s0)
    const s = rules.editPost(s0, 'a', 'p1', ' better body ', 'better title', 5)
    expect(s.posts[0]).toMatchObject({ body: 'better body', title: 'better title', editedAt: 5 })
  })

  it('deleting a question removes its answers and their replies', () => {
    let s = rules.createReply(q(), 'b', 'p1', 'ans', false, 1)
    s = rules.createReply(s, 'a', s.posts[1].id, 'reply', false, 2)
    s = rules.deletePost(s, 'o', 'p1')
    expect(s.posts.every((p) => p.deleted)).toBe(true)
  })

  it('owls cannot score another owl\'s answer, but can score a student\'s', () => {
    const users = [...base().users, { id: 'o2', name: 'O2', bearName: '', role: 'owl' as const }]
    let s = rules.createPost({ ...base(), users }, 'a', 'question', 't', 'b', false, 0)
    s = rules.createReply(s, 'o2', 'p1', 'owl answer', false, 1)
    s = rules.createReply(s, 'b', 'p1', 'student answer', false, 1)
    const owlAns = s.posts[1].id
    const studentAns = s.posts[2].id
    expect(rules.setOwlScore(s, 'o', owlAns, 5, 2)).toBe(s)
    s = rules.setOwlScore(s, 'o', studentAns, 5, 2)
    expect(s.posts.find((p) => p.id === studentAns)?.owlScore).toBe(5)
  })
})

describe('sections', () => {
  it('only owls manage sections; names are trimmed and unique', () => {
    const s0 = base()
    expect(rules.addSection(s0, 'a', 'Homework')).toBe(s0)
    let s = rules.addSection(s0, 'o', '  Homework  ')
    expect(s.sections.map((x) => x.name)).toEqual(['Homework'])
    expect(rules.addSection(s, 'o', 'homework')).toBe(s)
    expect(rules.addSection(s, 'o', '   ')).toBe(s)
    s = rules.renameSection(s, 'o', s.sections[0].id, 'Psets')
    expect(s.sections[0].name).toBe('Psets')
    expect(rules.renameSection(s, 'a', s.sections[0].id, 'x')).toBe(s)
  })

  it('threads are tagged on creation or later by the author or an owl; unknown sections are ignored', () => {
    let s = rules.addSection(base(), 'o', 'Exams')
    const sec = s.sections[0].id
    s = rules.createPost(s, 'a', 'question', 't', 'b', false, 0, sec)
    expect(s.posts[0].sectionId).toBe(sec)
    s = rules.createPost(s, 'a', 'post', 't2', 'b', false, 1, 'nope')
    expect(s.posts[1].sectionId).toBeNull()
    expect(rules.setPostSection(s, 'b', s.posts[1].id, sec)).toBe(s) // not author, not owl
    s = rules.setPostSection(s, 'a', s.posts[1].id, sec)
    expect(s.posts[1].sectionId).toBe(sec)
    s = rules.setPostSection(s, 'o', s.posts[1].id, null)
    expect(s.posts[1].sectionId).toBeNull()
  })

  it('deleting a section untags its threads but keeps them', () => {
    let s = rules.addSection(base(), 'o', 'Exams')
    const sec = s.sections[0].id
    s = rules.createPost(s, 'a', 'question', 't', 'b', false, 0, sec)
    s = rules.deleteSection(s, 'o', sec)
    expect(s.sections).toHaveLength(0)
    expect(s.posts[0]).toMatchObject({ deleted: false, sectionId: null })
  })
})

describe('leaderboard', () => {
  it('ranks students by weight, shares ranks on ties, and leaves owls out', () => {
    const users = [
      { id: 'a', name: 'Ann', bearName: 'Acorn', role: 'student' as const },
      { id: 'b', name: 'Ben', bearName: 'Bun', role: 'student' as const },
      { id: 'c', name: 'Cat', bearName: 'Chip', role: 'student' as const },
      { id: 'd', name: 'Dee', bearName: 'Dot', role: 'student' as const },
      { id: 'o', name: 'Owl', bearName: '', role: 'owl' as const },
    ]
    const grant = (userId: string, amount: number) => ({
      id: `l-${userId}`, userId, currency: 'fish' as const, source: 'seed' as const, amount, multiplier: 1, createdAt: 0,
    })
    const s: State = { ...base(), users, ledger: [grant('a', 10), grant('b', 4), grant('c', 4), grant('o', 99)] }
    const rows = leaderboard(s, users[4])
    expect(rows.map((r) => [r.name, r.rank, r.weight])).toEqual([
      ['Ann', 1, 50],
      ['Ben', 2, 20],
      ['Cat', 2, 20],
      ['Dee', 4, 0],
    ])
    expect(rows.map((r) => r.bearName)).toEqual(['Acorn', 'Bun', 'Chip', 'Dot'])
  })
})
