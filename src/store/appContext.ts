import { createContext } from 'react'
import type { ClassSummary, Person } from '../lib/types'
import type { JoinResult } from './worldContext'

/** Who is signed in. In demo mode (no Supabase keys) there is no login, just a switcher. */
export interface AuthStore {
  status: 'loading' | 'signedOut' | 'signedIn'
  person: Person | null
  /** Demo mode only: accounts you can switch between. */
  demoPeople?: Person[]
  setDemoPerson?: (id: string) => void
  /** Each returns an error message to show, or null on success. */
  signIn: (username: string, password: string) => Promise<string | null>
  signUp: (username: string, displayName: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}
export const AuthContext = createContext<AuthStore | null>(null)

/** The classes the signed-in person is in (the home screen) and joining another one. */
export interface Directory {
  classes: ClassSummary[]
  loading: boolean
  join: (code: string, bearName: string) => Promise<JoinResult>
}
export const DirectoryContext = createContext<Directory | null>(null)
