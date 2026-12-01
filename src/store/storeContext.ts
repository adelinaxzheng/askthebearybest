import { createContext } from 'react'
import type { State, TopLevelKind, User } from '../lib/types'

export interface Store {
  state: State
  me: User
  setCurrentUser: (id: string) => void
  post: (kind: TopLevelKind, title: string, body: string, anonymous: boolean) => void
  reply: (parentId: string, body: string, anonymous: boolean) => void
  vote: (postId: string, value: 1 | -1 | 0) => void
  score: (answerId: string, score: number | null) => void
  pin: (postId: string) => void
  remove: (postId: string) => void
  addEvent: (name: string, multiplier: number, hours: number) => void
  removeEvent: (eventId: string) => void
}

export const StoreContext = createContext<Store | null>(null)
