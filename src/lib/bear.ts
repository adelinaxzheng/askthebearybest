import type { GameEvent, LedgerEntry, Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  lbsPerFish: 5,
  lbsPerBerry: 1,
  berriesPerQuestion: 1,
  berriesPerQuestionUpvote: 1,
  fishPerAnswer: 1,
  fishPerAnswerUpvote: 1,
  bearTierThresholdsLbs: [20, 40, 70, 100, 150, 200, 300, 450, 600],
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

export interface Totals {
  fish: number
  berries: number
}

/** Per-user totals from the ledger. Each currency floors at 0. */
export function totalsFor(ledger: LedgerEntry[], userId: string): Totals {
  let fish = 0
  let berries = 0
  for (const e of ledger) {
    if (e.userId !== userId) continue
    if (e.currency === 'fish') fish += e.amount
    else berries += e.amount
  }
  return { fish: Math.max(0, fish), berries: Math.max(0, berries) }
}

export function computeWeight(totals: Totals, s: Settings): number {
  return totals.fish * s.lbsPerFish + totals.berries * s.lbsPerBerry
}

/** Tier index = number of thresholds <= weight. */
export function bearTier(weightLbs: number, thresholds: number[]): number {
  return thresholds.filter((t) => t <= weightLbs).length
}

/** Highest multiplier among events active at `now`; 1 if none. */
export function activeMultiplier(events: GameEvent[], now: number): number {
  return events
    .filter((e) => e.startsAt <= now && now < e.endsAt)
    .reduce((max, e) => Math.max(max, e.multiplier), 1)
}
