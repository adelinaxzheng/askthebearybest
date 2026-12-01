import { useContext } from 'react'
import { WorldContext } from './worldContext'

export function useWorld() {
  const w = useContext(WorldContext)
  if (!w) throw new Error('useWorld must be used inside <WorldProvider>')
  return w
}
