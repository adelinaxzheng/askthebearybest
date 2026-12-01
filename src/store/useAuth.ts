import { useContext } from 'react'
import { AuthContext } from './appContext'

export function useAuth() {
  const a = useContext(AuthContext)
  if (!a) throw new Error('useAuth must be used inside an auth provider')
  return a
}
