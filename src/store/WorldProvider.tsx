import { useMemo, useState, type ReactNode } from 'react'
import { createWorld } from '../lib/seed'
import { owlLevel } from '../lib/bear'
import { owlAnswersOf, repliesFor, userStats } from '../lib/selectors'
import type { ClassSummary, State, World } from '../lib/types'
import { AuthContext, DirectoryContext, type AuthStore, type Directory } from './appContext'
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
        const squash = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
        const norm = squash(code)
        const course = norm && world.courses.find((c) => squash(c.joinCode) === norm || squash(c.owlJoinCode) === norm)
        if (!course) return { ok: false, error: 'No class matches that code.' }
        const cls = world.classes[course.id]
        if (cls.users.some((u) => u.id === person.id)) return { ok: false, error: "You're already in that class." }
        const role = squash(course.owlJoinCode) === norm ? 'owl' : 'student'
        const entry = { id: person.id, name: person.name, role, bearName: role === 'owl' ? '' : bearName.trim() || 'Bear' } as const
        setWorld((w) => ({ ...w, classes: { ...w.classes, [course.id]: { ...cls, users: [...cls.users, entry] } } }))
        return { ok: true, courseId: course.id }
      },
    }
  }, [world, personId])

  // Demo mode has no login: the "Viewing as" switcher stands in for it.
  const auth = useMemo<AuthStore>(
    () => ({
      status: 'signedIn',
      person: store.person,
      demoPeople: store.world.people,
      setDemoPerson: store.setPerson,
      signIn: async () => null,
      signUp: async () => null,
      signOut: async () => {},
    }),
    [store],
  )
  const directory = useMemo<Directory>(() => {
    const classes: ClassSummary[] = store.world.courses.flatMap((course) => {
      const state = store.world.classes[course.id]
      const me = state.users.find((u) => u.id === store.person.id)
      if (!me) return []
      const st = userStats(state, me.id, me)
      const unanswered = state.posts.filter(
        (p) => p.kind === 'question' && !p.deleted && repliesFor(state, p.id).length === 0,
      ).length
      const level = me.role === 'owl' ? owlLevel(owlAnswersOf(state, me.id), state.settings.answersPerOwlLevel) : 0
      return [{ course, role: me.role, bearName: me.bearName, fish: st.fish, berries: st.berries, weight: st.weight, tier: st.tier, unanswered, pantryFish: st.pantry.fish, pantryBerries: st.pantry.berries, owlLevel: level }]
    })
    return { classes, loading: false, join: async (code, bearName) => store.join(code, bearName) }
  }, [store])

  return (
    <WorldContext.Provider value={store}>
      <AuthContext.Provider value={auth}>
        <DirectoryContext.Provider value={directory}>{children}</DirectoryContext.Provider>
      </AuthContext.Provider>
    </WorldContext.Provider>
  )
}
