import { DEFAULT_SETTINGS, totalsFor } from './bear'
import * as rules from './rules'
import type { Course, GameEvent, Person, Role, Section, State, User, World } from './types'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

export const people: Person[] = [
  { id: 'u-maya', name: 'Maya' },
  { id: 'u-jordan', name: 'Jordan' },
  { id: 'u-sam', name: 'Sam' },
  { id: 'u-priya', name: 'Priya' },
  { id: 'u-alex', name: 'Alex' },
  { id: 'u-riley', name: 'Riley (TA)' },
  { id: 'u-okafor', name: 'Prof. Okafor' },
  { id: 'u-lin', name: 'Prof. Lin' },
]

export const courses: Course[] = [
  { id: 'algo', name: 'CSCI 0200: Algorithms', joinCode: 'ALGO-2026', owlJoinCode: 'ALGO-OWL' },
  { id: 'soft', name: 'CSCI 0320: Software Engineering', joinCode: 'SOFT-2026', owlJoinCode: 'SOFT-OWL' },
  { id: 'apma', name: 'APMA 0350: Applied Math', joinCode: 'APMA-2026', owlJoinCode: 'APMA-OWL' },
]

/** One person's membership in one class: role and bear name are per class. */
const member = (id: string, role: Role, bearName = ''): User => ({
  id,
  name: people.find((p) => p.id === id)?.name ?? id,
  bearName,
  role,
})

function emptyState(users: User[], events: GameEvent[], sections: Section[] = []): State {
  return { users, posts: [], votes: [], events, sections, ledger: [], fed: {}, feeding: true, settings: DEFAULT_SETTINGS, nextId: 1 }
}

/** Food earned "before the demo" so bears have different sizes. */
function grant(s: State, userId: string, fish: number, at: number): State {
  return {
    ...s,
    nextId: s.nextId + 1,
    ledger: [
      ...s.ledger,
      { id: `l${s.nextId}`, userId, currency: 'fish', source: 'seed', amount: fish, multiplier: 1, createdAt: at },
    ],
  }
}

const nextPostId = (s: State) => `p${s.nextId}`

/**
 * Demo food is "already fed" so bears start at their old weights, except for the pantries given
 * here, which are left unfed so the feed buttons have something to do.
 */
function settle(s: State, pantry: Record<string, { fish: number; berries: number }> = {}): State {
  const fed: State['fed'] = {}
  for (const u of s.users) {
    if (u.role !== 'student') continue
    const earned = totalsFor(s.ledger, u.id)
    const p = pantry[u.id] ?? { fish: 0, berries: 0 }
    fed[u.id] = { fish: Math.max(0, earned.fish - p.fish), berries: Math.max(0, earned.berries - p.berries) }
  }
  return { ...s, fed }
}

function algorithms(now: number): State {
  let s = emptyState(
    [
      member('u-maya', 'student', 'Honey'),
      member('u-jordan', 'student', 'Biscuit'),
      member('u-sam', 'student', 'Mochi'),
      member('u-priya', 'student', 'Waffles'),
      member('u-alex', 'student', 'Pip'),
      member('u-riley', 'owl'),
      member('u-okafor', 'owl'),
    ],
    [
      { id: 'e-past', name: 'Midterm Madness', multiplier: 1.5, startsAt: now - 3 * DAY, endsAt: now - 3 * DAY + 6 * HOUR },
      { id: 'e-now', name: 'Finals Eve', multiplier: 2, startsAt: now - HOUR, endsAt: now + 2 * DAY },
    ],
    [
      { id: 's-lectures', name: 'Lectures' },
      { id: 's-homework', name: 'Homework' },
      { id: 's-exams', name: 'Exams' },
      { id: 's-logistics', name: 'Logistics' },
    ],
  )
  for (const [id, fish] of [['u-maya', 14], ['u-jordan', 30], ['u-sam', 78], ['u-priya', 45], ['u-alex', 3]] as const) {
    s = grant(s, id, fish, now - 10 * DAY)
  }

  const q1 = nextPostId(s)
  s = rules.createPost(s, 'u-jordan', 'question', 'Why is binary search O(log n)?', 'I get that we halve the array each time, but how do I turn that into a formal runtime? Is it just "log base 2 of n steps"?', false, now - 3 * DAY, 's-lectures')
  const a1 = nextPostId(s)
  s = rules.createReply(s, 'u-sam', q1, 'Each step cuts the remaining range in half, so after k steps you have n / 2^k elements left. You stop when that hits 1, i.e. k = log2(n). Each step is O(1) work, so total O(log n).', false, now - 3 * DAY + HOUR)
  const a2 = nextPostId(s)
  s = rules.createReply(s, 'u-priya', q1, 'Another way to see it: write the recurrence T(n) = T(n/2) + O(1). By the master theorem (a=1, b=2, d=0) that gives O(log n).', false, now - 2 * DAY)
  s = rules.setOwlScore(s, 'u-riley', a1, 5, now - 2 * DAY)
  s = rules.setOwlScore(s, 'u-riley', a2, 4, now - 2 * DAY)
  for (const v of ['u-jordan', 'u-maya', 'u-alex', 'u-priya'] as const) s = rules.castVote(s, v, a1, 1, now - DAY)
  for (const v of ['u-jordan', 'u-sam'] as const) s = rules.castVote(s, v, a2, 1, now - DAY)
  for (const v of ['u-maya', 'u-sam', 'u-priya'] as const) s = rules.castVote(s, v, q1, 1, now - DAY)

  const q2 = nextPostId(s)
  s = rules.createPost(s, 'u-maya', 'question', 'When would I actually pick a queue over a stack?', "I can recite the definitions, but I can't think of real situations where order matters.", true, now - 20 * HOUR, 's-lectures')
  s = rules.createReply(s, 'u-alex', q2, 'BFS uses a queue (explore closest nodes first); DFS uses a stack (go deep first). Print queues and task schedulers are queues; undo history and the call stack are stacks.', false, now - 18 * HOUR)
  s = rules.castVote(s, 'u-sam', q2, 1, now - 17 * HOUR)

  const q3 = nextPostId(s)
  s = rules.createPost(s, 'u-alex', 'question', 'Is the final cumulative?', 'Does it cover material from before the midterm?', false, now - 5 * HOUR, 's-exams')
  s = rules.createReply(s, 'u-okafor', q3, 'Yes, but weighted toward the second half. Expect about 30% on earlier material.', false, now - 4 * HOUR)

  s = rules.createPost(s, 'u-okafor', 'announcement', 'Final exam logistics and review session', 'Review session is Thursday 6pm in the main lecture hall. Bring questions: the best answers from this board get shout-outs.', false, now - 30 * MIN, 's-logistics')

  const g1 = nextPostId(s)
  s = rules.createPost(s, 'u-jordan', 'post', 'Study group for Thursday?', 'Thinking of meeting in the library after the review session to go over graph problems. Anyone in?', false, now - 2 * HOUR)
  s = rules.createReply(s, 'u-sam', g1, "I'm in! Bringing snacks.", false, now - HOUR)

  // A few more questions the owls answer, so the two owls sit at different levels.
  const extra: [string, string, string, string][] = [
    ['u-priya', 'What is amortized analysis?', 'u-riley', 'Spreading the cost of a rare expensive operation across many cheap ones, like resizing a dynamic array.'],
    ['u-jordan', 'BFS or DFS for shortest paths?', 'u-riley', 'BFS on unweighted graphs: it reaches nodes in order of distance.'],
    ['u-sam', 'Why does quicksort degrade to O(n^2)?', 'u-okafor', 'Bad pivots keep producing one huge and one empty partition, e.g. an already sorted array with a first-element pivot.'],
  ]
  extra.forEach(([asker, title, owl, answer], i) => {
    const qid = nextPostId(s)
    s = rules.createPost(s, asker, 'question', title, 'Could someone explain?', false, now - (30 + i) * HOUR, 's-lectures')
    s = rules.createReply(s, owl, qid, answer, false, now - (29 + i) * HOUR)
  })
  s = rules.createReply(s, 'u-riley', q2, 'Also: a queue is how you model anything first-come, first-served.', false, now - 17 * HOUR)
  return settle(s, { 'u-maya': { fish: 4, berries: 2 } })
}

function softwareEng(now: number): State {
  let s = emptyState(
    [
      member('u-maya', 'student', 'Maple'),
      member('u-alex', 'student', 'Pebble'),
      member('u-jordan', 'student', 'Clover'),
      member('u-riley', 'owl'),
    ],
    [],
    [
      { id: 's-sprints', name: 'Sprints' },
      { id: 's-tooling', name: 'Tooling' },
    ],
  )
  for (const [id, fish] of [['u-maya', 6], ['u-alex', 60], ['u-jordan', 18]] as const) s = grant(s, id, fish, now - 10 * DAY)
  s = rules.createPost(s, 'u-riley', 'announcement', 'Sprint 2 demos are Friday', 'Each team gets 8 minutes. Sign up for a slot on the shared sheet by Wednesday night.', false, now - 6 * HOUR, 's-sprints')
  const q = nextPostId(s)
  s = rules.createPost(s, 'u-alex', 'question', 'How should a 4-person team split work?', 'We keep stepping on each other in the same files. Split by feature or by layer?', false, now - 9 * HOUR, 's-tooling')
  s = rules.createReply(s, 'u-maya', q, 'Split by feature (vertical slices) and agree on interfaces up front. Layers force everyone to wait on each other.', false, now - 8 * HOUR)
  s = rules.castVote(s, 'u-jordan', q, 1, now - 7 * HOUR)
  return settle(s, { 'u-maya': { fish: 2, berries: 0 } })
}

function appliedMath(now: number): State {
  let s = emptyState([member('u-priya', 'student', 'Waffles II'), member('u-sam', 'student', 'Mochi II'), member('u-lin', 'owl')], [], [{ id: 's-psets', name: 'Problem sets' }])
  s = grant(s, 'u-priya', 8, now - 10 * DAY)
  s = rules.createPost(s, 'u-lin', 'announcement', 'Welcome to APMA 0350', 'Problem set 1 is out. Use this board to ask each other questions before office hours.', false, now - 2 * DAY, 's-psets')
  s = rules.createPost(s, 'u-priya', 'question', 'Does a series that converges absolutely always converge?', 'I keep mixing up absolute and conditional convergence.', false, now - 5 * HOUR, 's-psets')
  return settle(s)
}

/** Demo world built through the same rules the app uses. */
export function createWorld(now: number): World {
  return { people, courses, classes: { algo: algorithms(now), soft: softwareEng(now), apma: appliedMath(now) } }
}
