import { createContext } from 'react'
import type { Course, Person, State, World } from '../lib/types'

export type JoinResult = { ok: true; courseId: string } | { ok: false; error: string }

/** App-wide store: who is logged in and every class they could be in. */
export interface WorldStore {
  world: World
  person: Person
  setPerson: (id: string) => void
  /** Apply a rules function to one class. */
  updateClass: (courseId: string, fn: (s: State) => State) => void
  /** Join a class by its student or owl join code. Each class gets its own bear. */
  join: (code: string, bearName: string) => JoinResult
  courseById: (id: string) => Course | undefined
}

export const WorldContext = createContext<WorldStore | null>(null)
