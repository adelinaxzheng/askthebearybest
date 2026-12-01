import { useMemo, useState, type ReactNode } from 'react'
import { createWorld } from '../lib/seed'
import type { State, World } from '../lib/types'
import { WorldContext, type WorldStore } from './worldContext'

/**
 * In-memory demo store for all classes. Every mutation goes through lib/rules.ts,
 * which mirrors the database triggers described in CLAUDE.md, so swapping in
 * Supabase later only replaces the providers in this folder.
 */
export function WorldProvider({ children }: { children: ReactNode }) {
  const [world, setWorld] = useState<World>(() => createWorld(Date.now()))
  const [personId, setPersonId] = useState('u-maya')

  const store = useMemo<WorldStore>(() => {
    const person = world.people.find((p) => p.id === personId) ?? world.people[0]
    return {
      world,
      person,
      setPerson: setPersonId,
      courseById: (id) => world.courses.find((c) => c.id === id),
      updateClass: (courseId: string, fn: (s: State) => State) =>
        setWorld((w) => (w.classes[courseId] ? { ...w, classes: { ...w.classes, [courseId]: fn(w.classes[courseId]) } } : w)),
      join: (code, bearName) => {
        const norm = code.trim().toUpperCase()
        const course = world.courses.find((c) => c.joinCode === norm || c.owlJoinCode === norm)
        if (!course) return { ok: false, error: 'No class matches that code.' }
        const cls = world.classes[course.id]
        if (cls.users.some((u) => u.id === person.id)) return { ok: false, error: "You're already in that class." }
        const role = course.owlJoinCode === norm ? 'owl' : 'student'
        const entry = { id: person.id, name: person.name, role, bearName: role === 'owl' ? '' : bearName.trim() || 'Bear' } as const
        setWorld((w) => ({ ...w, classes: { ...w.classes, [course.id]: { ...cls, users: [...cls.users, entry] } } }))
        return { ok: true, courseId: course.id }
      },
    }
  }, [world, personId])

  return <WorldContext.Provider value={store}>{children}</WorldContext.Provider>
}
