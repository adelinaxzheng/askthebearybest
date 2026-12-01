import { createContext } from 'react'
import type { State, User } from '../lib/types'

export interface Store {
  state: State
  me: User
  setCurrentUser: (id: string) => void
  ask: (title: string, body: string, anonymous: boolean) => void
  answer: (questionId: string, body: string, anonymous: boolean) => void
  vote: (postId: string, value: 1 | -1 | 0) => void
  score: (answerId: string, score: number | null) => void
  pin: (postId: string) => void
  remove: (postId: string) => void
  addEvent: (name: string, multiplier: number, hours: number) => void
  removeEvent: (eventId: string) => void
}

export const StoreContext = createContext<Store | null>(null)
