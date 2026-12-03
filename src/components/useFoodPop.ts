import { useContext } from 'react'
import { FoodPopContext } from './foodPopContext'

export function useFoodPop() {
  const api = useContext(FoodPopContext)
  if (!api) throw new Error('useFoodPop must be used inside <FoodPopProvider>')
  return api
}
