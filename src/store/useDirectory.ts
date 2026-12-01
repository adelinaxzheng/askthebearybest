import { useContext } from 'react'
import { DirectoryContext } from './appContext'

export function useDirectory() {
  const d = useContext(DirectoryContext)
  if (!d) throw new Error('useDirectory must be used inside a provider')
  return d
}
