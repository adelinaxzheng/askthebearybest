import { DEFAULT_SETTINGS } from './bear'
import * as rules from './rules'
import type { State, User } from './types'

export const COURSE_ID = 'demo'
export const COURSE_NAME = 'CSCI 0200: Algorithms (demo)'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

const users: User[] = [
  { id: 'u-maya', name: 'Maya', bearName: 'Honey', role: 'student' },
  { id: 'u-jordan', name: 'Jordan', bearName: 'Biscuit', role: 'student' },
  { id: 'u-sam', name: 'Sam', bearName: 'Mochi', role: 'student' },
  { id: 'u-priya', name: 'Priya', bearName: 'Waffles', role: 'student' },
  { id: 'u-alex', name: 'Alex', bearName: 'Pip', role: 'student' },
  { id: 'u-riley', name: 'Riley (TA)', bearName: '', role: 'owl' },
  { id: 'u-okafor', name: 'Prof. Okafor', bearName: '', role: 'owl' },
]

/** Demo state: built through the same rules the app uses, plus some pre-existing food. */
export function createSeedState(now: number): State {
  let s: State = {
    users,
    posts: [],
    votes: [],
    events: [
      { id: 'e-past', name: 'Midterm Madness', multiplier: 1.5, startsAt: now - 3 * DAY, endsAt: now - 3 * DAY + 6 * HOUR },
      { id: 'e-now', name: 'Finals Eve', multiplier: 2, startsAt: now - HOUR, endsAt: now + 2 * DAY },
    ],
    ledger: [],
    settings: DEFAULT_SETTINGS,
    nextId: 1,
  }

  // Food earned "before the demo" so the zoo has bears of different sizes.
  const history: [string, number][] = [
    ['u-maya', 14],
    ['u-jordan', 30],
    ['u-sam', 78],
    ['u-priya', 45],
    ['u-alex', 3],
  ]
  for (const [userId, fish] of history) {
    s = {
      ...s,
      nextId: s.nextId + 1,
      ledger: [
        ...s.ledger,
        { id: `l${s.nextId}`, userId, currency: 'fish', source: 'seed', amount: fish, multiplier: 1, createdAt: now - 10 * DAY },
      ],
    }
  }

  const q1 = `p${s.nextId}`
  s = rules.createPost(s, 'u-jordan', 'question', 'Why is binary search O(log n)?', 'I get that we halve the array each time, but how do I turn that into a formal runtime? Is it just "log base 2 of n steps"?', false, now - 3 * DAY)
  const a1 = `p${s.nextId}`
  s = rules.createReply(s, 'u-sam', q1, 'Each step cuts the remaining range in half, so after k steps you have n / 2^k elements left. You stop when that hits 1, i.e. k = log2(n). Each step is O(1) work, so total O(log n).', false, now - 3 * DAY + HOUR)
  const a2 = `p${s.nextId}`
  s = rules.createReply(s, 'u-priya', q1, 'Another way to see it: write the recurrence T(n) = T(n/2) + O(1). By the master theorem (a=1, b=2, d=0) that gives O(log n).', false, now - 2 * DAY)
  s = rules.setOwlScore(s, 'u-riley', a1, 5, now - 2 * DAY)
  s = rules.setOwlScore(s, 'u-riley', a2, 4, now - 2 * DAY)
  for (const v of ['u-jordan', 'u-maya', 'u-alex'] as const) s = rules.castVote(s, v, a1, 1, now - DAY)
  s = rules.castVote(s, 'u-jordan', a2, 1, now - DAY)
  s = rules.castVote(s, 'u-maya', q1, 1, now - DAY)

  const q2 = `p${s.nextId}`
  s = rules.createPost(s, 'u-maya', 'question', 'When would I actually pick a queue over a stack?', 'I can recite the definitions, but I can\'t think of real situations where order matters.', true, now - 20 * HOUR)
  s = rules.createReply(s, 'u-alex', q2, 'BFS uses a queue (explore closest nodes first); DFS uses a stack (go deep first). Print queues and task schedulers are queues; undo history and the call stack are stacks.', false, now - 18 * HOUR)
  s = rules.castVote(s, 'u-sam', q2, 1, now - 17 * HOUR)

  const q3 = `p${s.nextId}`
  s = rules.createPost(s, 'u-alex', 'question', 'Is the final cumulative?', 'Does it cover material from before the midterm?', false, now - 5 * HOUR)
  s = rules.createReply(s, 'u-okafor', q3, 'Yes, but weighted toward the second half. Expect about 30% on earlier material.', false, now - 4 * HOUR)

  s = rules.createPost(s, 'u-okafor', 'announcement', 'Final exam logistics and review session', 'Review session is Thursday 6pm in the main lecture hall. Bring questions: the best answers from this board get shout-outs.', false, now - 30 * MIN)

  const g1 = `p${s.nextId}`
  s = rules.createPost(s, 'u-jordan', 'post', 'Study group for Thursday?', 'Thinking of meeting in the library after the review session to go over graph problems. Anyone in?', false, now - 2 * HOUR)
  s = rules.createReply(s, 'u-sam', g1, 'I\'m in! Bringing snacks.', false, now - HOUR)
  return s
}
