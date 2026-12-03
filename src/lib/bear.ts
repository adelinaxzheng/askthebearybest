import type { GameEvent, LedgerEntry, Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  lbsPerFish: 5,
  lbsPerBerry: 1,
  berriesPerQuestion: 1,
  berriesPerQuestionUpvote: 1,
  berriesPerPost: 1,
  fishPerAnswer: 1,
  fishPerAnswerUpvote: 1,
  bearTierThresholdsLbs: [20, 40, 70, 100, 150, 200, 300, 450, 600],
  answersPerOwlLevel: 2,
}

export const TIER_NAMES = [
  'Hungry Cub',
  'Scrawny',
  'Lean',
  'Snacker',
  'Forager',
  'Well-Fed',
  'Plump',
  'Chonky',
  'Heavyweight',
  'Fat Bear Champion',
]

/** Owl progression: ten owls, from a baby owl to a wise old one. */
export const OWL_NAMES = [
  'Baby Owl',
  'Fluffy Owlet',
  'Fledgling',
  'Young Owl',
  'Watchful Owl',
  'Keen Owl',
  'Sharp-Eyed Owl',
  'Scholar Owl',
  'Elder Owl',
  'Wise Old Owl',
]
export const OWL_MAX_LEVEL = OWL_NAMES.length - 1

/** Every `perLevel` answers to other people's questions moves an owl up one level. */
export function owlLevel(answers: number, perLevel: number): number {
  return Math.min(OWL_MAX_LEVEL, Math.floor(answers / Math.max(1, perLevel)))
}

export interface Totals {
  fish: number
  berries: number
}

/** Raw per-user sums from the ledger (can be negative after downvotes). */
export function sumLedger(ledger: LedgerEntry[], userId: string): Totals {
  let fish = 0
  let berries = 0
  for (const e of ledger) {
    if (e.userId !== userId) continue
    if (e.currency === 'fish') fish += e.amount
    else berries += e.amount
  }
  return { fish, berries }
}

/**
 * The pantry: food earned and not yet fed to the bear. It never goes below zero; if downvotes
 * push earnings under what was already fed, new earnings first make up the difference.
 */
export function pantryOf(ledger: LedgerEntry[], fed: Record<string, Totals>, userId: string): Totals {
  const earned = sumLedger(ledger, userId)
  const f = fed[userId] ?? { fish: 0, berries: 0 }
  return { fish: Math.max(0, earned.fish - f.fish), berries: Math.max(0, earned.berries - f.berries) }
}

/** Per-user earned totals from the ledger. Each currency floors at 0. */
export function totalsFor(ledger: LedgerEntry[], userId: string): Totals {
  const t = sumLedger(ledger, userId)
  return { fish: Math.max(0, t.fish), berries: Math.max(0, t.berries) }
}

export function computeWeight(totals: Totals, s: Settings): number {
  return totals.fish * s.lbsPerFish + totals.berries * s.lbsPerBerry
}

/** Tier index = number of thresholds <= weight. */
export function bearTier(weightLbs: number, thresholds: number[]): number {
  return thresholds.filter((t) => t <= weightLbs).length
}

/**
 * What starting a question / a general post (berries) or answering someone else's question (fish)
 * is expected to earn right now, bonus events included. Mirrors the database; used only for the
 * "+1 berry" pop, which shows what the pantry actually gained.
 */
export function earnedForPosting(
  s: { settings: Settings; events: GameEvent[] },
  what: 'question' | 'post' | 'answer',
  now: number,
): Totals {
  const m = activeMultiplier(s.events, now)
  if (what === 'question') return { fish: 0, berries: s.settings.berriesPerQuestion * m }
  if (what === 'post') return { fish: 0, berries: s.settings.berriesPerPost * m }
  return { fish: s.settings.fishPerAnswer * m, berries: 0 }
}

/** Highest multiplier among events active at `now`; 1 if none. */
export function activeMultiplier(events: GameEvent[], now: number): number {
  return events
    .filter((e) => e.startsAt <= now && now < e.endsAt)
    .reduce((max, e) => Math.max(max, e.multiplier), 1)
}
