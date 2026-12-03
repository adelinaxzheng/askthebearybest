import type { SupabaseClient } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import { loadClass } from '../lib/supabaseData'
import { supabase } from '../lib/supabase'
import { myVote } from '../lib/selectors'
import { StoreContext, type Store } from './storeContext'
import { useAuth } from './useAuth'
import { useDirectory } from './useDirectory'

/**
 * Supabase-backed store for one class. Reads are plain queries (row level security limits them
 * to classes you're in); every write is a database function, so the rules live in the database.
 * The class refreshes after each action and every few seconds so classmates' activity shows up.
 */
export function SupabaseCourseProvider({ courseId, children }: { courseId: string; children: ReactNode }) {
  const sb = supabase as SupabaseClient
  const qc = useQueryClient()
  const { person } = useAuth()
  const { classes } = useDirectory()
  const [error, setError] = useState<string | null>(null)

  const course = classes.find((c) => c.course.id === courseId)?.course
  const query = useQuery({
    queryKey: ['course', courseId, person?.id],
    queryFn: () => loadClass(sb, courseId, person?.id ?? ''),
    refetchInterval: 10_000,
  })
  const state = query.data
  const me = state?.users.find((u) => u.id === person?.id)

  const store = useMemo<Store | null>(() => {
    if (!state || !course || !me) return null

    /** Call a database function, refresh, and surface its error message if it refuses. */
    const call = async (fn: string, args: Record<string, unknown>): Promise<{ ok: boolean; data: unknown }> => {
      const { data, error: err } = await sb.rpc(fn, args)
      if (err) {
        setError(err.message)
        return { ok: false, data: null }
      }
      setError(null)
      await Promise.all([qc.invalidateQueries({ queryKey: ['course', courseId] }), qc.invalidateQueries({ queryKey: ['classes'] })])
      return { ok: true, data }
    }

    return {
      courseId,
      course,
      base: `/c/${courseId}`,
      state,
      me,
      post: async (kind, title, body, anonymous, sectionId = null) => {
        const r = await call('create_post', { p_course: courseId, p_kind: kind, p_title: title, p_body: body, p_anonymous: anonymous, p_section: sectionId })
        return r.ok ? (r.data as string) : null
      },
      reply: (parentId, body, anonymous) => void call('create_reply', { p_parent: parentId, p_body: body, p_anonymous: anonymous }),
      edit: (postId, body, title) => void call('edit_post', { p_post: postId, p_body: body, p_title: title ?? null }),
      vote: (postId, value) => {
        const dir = value - myVote(state, postId, me.id)
        if (dir === 1 || dir === -1) void call('vote_step', { p_post: postId, p_dir: dir })
      },
      score: (postId, score) => void call('set_owl_score', { p_post: postId, p_score: score }),
      pin: (postId) => void call('toggle_pin', { p_post: postId }),
      remove: (postId) => void call('delete_post', { p_post: postId }),
      addEvent: (name, multiplier, hours) => void call('add_event', { p_course: courseId, p_name: name, p_multiplier: multiplier, p_hours: Math.round(hours) }),
      removeEvent: (eventId) => void call('remove_event', { p_event: eventId }),
      addSection: (name) => void call('add_section', { p_course: courseId, p_name: name }),
      renameSection: (sectionId, name) => void call('rename_section', { p_section: sectionId, p_name: name }),
      removeSection: (sectionId) => void call('delete_section', { p_section: sectionId }),
      setSection: (postId, sectionId) => void call('set_post_section', { p_post: postId, p_section: sectionId }),
      feed: async (what) => (await call('feed_bear', { p_course: courseId, p_what: what })).ok,
      error,
      clearError: () => setError(null),
    }
  }, [sb, qc, state, course, me, courseId, error])

  if (query.isPending) return <p className="py-10 text-center text-bark/70">Loading class…</p>
  if (query.isError) {
    return (
      <div className="py-10 text-center">
        <p className="font-semibold text-red-700">Couldn't load this class.</p>
        <p className="mt-1 text-sm text-bark/70">{query.error.message}</p>
        <button type="button" onClick={() => void query.refetch()} className="mt-3 rounded-full bg-honey px-4 py-1.5 text-sm font-bold text-bark-dark">
          Try again
        </button>
      </div>
    )
  }
  if (!store) return null
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
