import { describe, expect, it } from 'vitest'
import { bearTier, computeWeight, owlLevel, pantryOf } from './bear'
import { leaderboard, owlProgress, postScore, userStats } from './selectors'
import { buildClassState, type ClassRows } from './supabaseData'

const rows: ClassRows = {
  enrollments: [
    { user_id: 'maya', role: 'student', bear_name: 'Honey', profiles: { display_name: 'Maya' } },
    { user_id: 'sam', role: 'student', bear_name: 'Mochi', profiles: [{ display_name: 'Sam' }] },
    { user_id: 'riley', role: 'owl', bear_name: '', profiles: { display_name: 'Riley (TA)' } },
  ],
  posts: [
    { id: 'q1', kind: 'question', parent_id: null, author_id: null, title: 'Why?', body: 'b', anonymous: true, pinned: false, section_id: 's1', owl_score: null, edited_at: null, created_at: '2026-12-01T10:00:00Z' },
    { id: 'a1', kind: 'answer', parent_id: 'q1', author_id: 'sam', title: null, body: 'because', anonymous: false, pinned: false, section_id: null, owl_score: 4, edited_at: '2026-12-01T11:00:00Z', created_at: '2026-12-01T10:30:00Z' },
  ],
  votes: [{ post_id: 'a1', voter_id: 'maya', value: 1 }],
  events: [{ id: 'e1', name: 'Finals eve', multiplier: '2', starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-02T00:00:00Z' }],
  sections: [{ id: 's1', name: 'Exams' }],
  settings: {
    lbs_per_fish: '5', lbs_per_berry: '1', berries_per_question: 1, berries_per_question_upvote: 1,
    fish_per_answer: 1, fish_per_answer_upvote: 1, bear_tier_thresholds_lbs: [20, 40, 70],
  },
  stats: [
    // FED food (public): this is what sets weight
    { user_id: 'maya', fish_total: 0, berry_total: '3' },
    { user_id: 'sam', fish_total: '12.5', berry_total: 0 },
    { user_id: 'riley', fish_total: 0, berry_total: 0 },
  ],
  pantry: { fish: '4', berries: 1 },
  owlStats: [{ user_id: 'riley', answers: 5 }],
  viewerId: 'maya',
}

describe('buildClassState', () => {
  const s = buildClassState(rows)
  const maya = s.users[0]

  it('maps the roster, posts, votes, events, sections and settings', () => {
    expect(s.users.map((u) => [u.name, u.bearName, u.role])).toEqual([['Maya', 'Honey', 'student'], ['Sam', 'Mochi', 'student'], ['Riley (TA)', '', 'owl']])
    expect(s.posts[0]).toMatchObject({ authorId: '', anonymous: true, sectionId: 's1', title: 'Why?' })
    expect(s.posts[1]).toMatchObject({ authorId: 'sam', owlScore: 4, parentId: 'q1', title: undefined })
    expect(s.posts[1].editedAt).toBe(Date.parse('2026-12-01T11:00:00Z'))
    expect(s.events[0]).toMatchObject({ multiplier: 2, startsAt: Date.parse('2026-12-01T00:00:00Z') })
    expect(s.sections).toEqual([{ id: 's1', name: 'Exams' }])
    expect(s.settings).toMatchObject({ lbsPerFish: 5, bearTierThresholdsLbs: [20, 40, 70] })
  })

  it('keeps the existing selectors working: scores, stats and the leaderboard', () => {
    expect(postScore(s, s.posts[0])).toBe(1) // implicit self-upvote
    expect(postScore(s, s.posts[1])).toBe(1)
    const sam = userStats(s, 'sam', maya)
    expect(sam.fish).toBe(12.5)
    expect(sam.weight).toBe(computeWeight({ fish: 12.5, berries: 0 }, s.settings))
    expect(sam.tier).toBe(bearTier(62.5, s.settings.bearTierThresholdsLbs))
    expect(leaderboard(s, maya).map((r) => [r.name, r.rank, r.weight])).toEqual([['Sam', 1, 62.5], ['Maya', 2, 3]])
  })

  it('does not count other people\'s anonymous posts on public profiles', () => {
    expect(userStats(s, 'sam', maya).answered).toBe(1)
    expect(userStats(s, 'maya', s.users[1]).asked).toBe(0) // author hidden, so not attributed to anyone
  })

  it('weight is fed food; the viewer\'s own pantry is rebuilt from the database, other people\'s stays private', () => {
    expect(s.feeding).toBe(true)
    expect(s.fed.maya).toEqual({ fish: 0, berries: 3 })
    expect(pantryOf(s.ledger, s.fed, 'maya')).toEqual({ fish: 4, berries: 1 })
    expect(pantryOf(s.ledger, s.fed, 'sam')).toEqual({ fish: 0, berries: 0 }) // not exposed
    expect(userStats(s, 'maya', maya).weight).toBe(3) // 3 berries fed; the pantry adds nothing yet
  })

  it('reads owl answer counts from the database and settings default sensibly', () => {
    expect(owlProgress(s, 'riley')).toMatchObject({ answers: 5, level: owlLevel(5, 2), toNext: 1 })
    expect(s.settings.answersPerOwlLevel).toBe(2) // column absent before the migration
  })

  it('stays usable before the feeding and owl migrations are applied', () => {
    const old = buildClassState({ ...rows, pantry: null, owlStats: null })
    expect(old.feeding).toBe(false)
    expect(old.ledger).toEqual([])
    expect(userStats(old, 'sam', maya).weight).toBe(62.5) // the view still holds earned food then
    expect(old.owlAnswers).toBeUndefined()
  })
})
