import { createContext } from 'react'
import type { Totals } from '../lib/bear'

/** Tell the pop host what an action is expected to earn; it shows what the pantry really gained. */
export interface FoodPopApi {
  announce: (expected: Totals) => void
}

export const FoodPopContext = createContext<FoodPopApi | null>(null)
