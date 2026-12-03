import { createContext } from 'react'
import type { FeedWhat } from '../lib/rules'
import type { Course, State, TopLevelKind, User } from '../lib/types'

/** Store scoped to ONE class (`state` is that class's data, `me` is my membership in it). */
export interface Store {
  courseId: string
  course: Course
  /** Route prefix for this class, e.g. /c/algo */
  base: string
  state: State
  me: User
  post: (kind: TopLevelKind, title: string, body: string, anonymous: boolean, sectionId?: string | null) => Promise<string | null>
  reply: (parentId: string, body: string, anonymous: boolean) => void
  edit: (postId: string, body: string, title?: string) => void
  vote: (postId: string, value: 1 | -1 | 0) => void
  score: (answerId: string, score: number | null) => void
  pin: (postId: string) => void
  remove: (postId: string) => void
  addEvent: (name: string, multiplier: number, hours: number) => void
  removeEvent: (eventId: string) => void
  /** Feed my bear one fish, one berry, or everything in the pantry. Resolves true if it worked. */
  feed: (what: FeedWhat) => Promise<boolean>
  /** The last error from a failed action (shown in a dismissible banner). */
  error: string | null
  clearError: () => void
  addSection: (name: string) => void
  renameSection: (sectionId: string, name: string) => void
  removeSection: (sectionId: string) => void
  setSection: (postId: string, sectionId: string | null) => void
}

export const StoreContext = createContext<Store | null>(null)
