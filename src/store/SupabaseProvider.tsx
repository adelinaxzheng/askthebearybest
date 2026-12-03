import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { normalizeUsername, usernameToEmail, validateSignIn, validateSignUp } from '../lib/auth'
import { supabase } from '../lib/supabase'
import type { ClassSummary, Person } from '../lib/types'
import { AuthContext, DirectoryContext, type AuthStore, type Directory } from './appContext'

interface ClassRow {
  course_id: string
  name: string
  role: 'student' | 'owl'
  bear_name: string
  fish_total: number | string
  berry_total: number | string
  weight_lbs: number | string
  tier: number
  unanswered: number
  // present once the feeding / owl-levels migrations have been applied
  pantry_fish?: number | string
  pantry_berries?: number | string
  owl_level?: number
}

const friendly = (message: string) => {
  const m = message.toLowerCase()
  if (m.includes('invalid login')) return 'Wrong username or password.'
  if (m.includes('already registered') || m.includes('already exists')) return 'That username is taken.'
  if (m.includes('rate limit')) return 'Too many attempts. Wait a minute and try again.'
  return message
}

/** Real accounts and classes, backed by Supabase. Only mounted when the env keys are set. */
export function SupabaseProvider({ children }: { children: ReactNode }) {
  const sb = supabase as SupabaseClient
  const qc = useQueryClient()
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    let alive = true
    void sb.auth.getSession().then(({ data }) => alive && setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [sb])

  const person = useMemo<Person | null>(() => {
    const u = session?.user
    if (!u) return null
    const meta = u.user_metadata as { display_name?: string; username?: string }
    return { id: u.id, name: meta.display_name || meta.username || 'You' }
  }, [session])

  const auth = useMemo<AuthStore>(
    () => ({
      status: session === undefined ? 'loading' : session ? 'signedIn' : 'signedOut',
      person,
      signIn: async (username, password) => {
        const invalid = validateSignIn(username, password)
        if (invalid) return invalid
        const { error } = await sb.auth.signInWithPassword({ email: usernameToEmail(username), password })
        return error ? friendly(error.message) : null
      },
      signUp: async (username, displayName, password) => {
        const invalid = validateSignUp(username, displayName, password)
        if (invalid) return invalid
        const uname = normalizeUsername(username)
        const { data: free, error: lookupError } = await sb.rpc('username_available', { u: uname })
        if (lookupError) return friendly(lookupError.message)
        if (!free) return 'That username is taken.'
        const { data, error } = await sb.auth.signUp({
          email: usernameToEmail(uname),
          password,
          options: { data: { username: uname, display_name: displayName.trim() } },
        })
        if (error) return friendly(error.message)
        if (!data.session) {
          return 'Your account was created but sign-in is waiting on email confirmation. Ask the site admin to turn off "Confirm email" in Supabase.'
        }
        return null
      },
      signOut: async () => {
        await sb.auth.signOut()
        qc.clear()
      },
    }),
    [sb, qc, session, person],
  )

  const classesQuery = useQuery({
    queryKey: ['classes', person?.id],
    enabled: !!person,
    refetchInterval: 20_000,
    queryFn: async (): Promise<ClassSummary[]> => {
      const { data, error } = await sb.rpc('my_classes')
      if (error) throw new Error(error.message)
      return ((data ?? []) as ClassRow[]).map((r) => ({
        course: { id: r.course_id, name: r.name, joinCode: '', owlJoinCode: '' },
        role: r.role,
        bearName: r.bear_name,
        fish: Number(r.fish_total),
        berries: Number(r.berry_total),
        weight: Number(r.weight_lbs),
        tier: r.tier,
        unanswered: r.unanswered,
        pantryFish: Number(r.pantry_fish ?? 0),
        pantryBerries: Number(r.pantry_berries ?? 0),
        owlLevel: r.owl_level ?? 0,
      }))
    },
  })

  const directory = useMemo<Directory>(
    () => ({
      classes: classesQuery.data ?? [],
      loading: !!person && classesQuery.isPending,
      join: async (code, bearName) => {
        const { data, error } = await sb.rpc('join_course', { p_code: code, p_bear: bearName })
        if (error) return { ok: false, error: friendly(error.message) }
        await qc.invalidateQueries({ queryKey: ['classes'] })
        return { ok: true, courseId: data as string }
      },
    }),
    [sb, qc, person, classesQuery.data, classesQuery.isPending],
  )

  return (
    <AuthContext.Provider value={auth}>
      <DirectoryContext.Provider value={directory}>{children}</DirectoryContext.Provider>
    </AuthContext.Provider>
  )
}
