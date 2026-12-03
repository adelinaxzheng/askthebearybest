import { useMemo, type ReactNode } from 'react'
import * as rules from '../lib/rules'
import { useWorld } from './useWorld'
import { StoreContext, type Store } from './storeContext'

/** Demo (in-memory) store scoped to one class and the viewer's membership in it. */
export function DemoCourseProvider({ courseId, children }: { courseId: string; children: ReactNode }) {
  const { world, person, updateClass, courseById } = useWorld()
  const state = world.classes[courseId]
  const course = courseById(courseId)
  const me = state?.users.find((u) => u.id === person.id)

  const store = useMemo<Store | null>(() => {
    if (!state || !course || !me) return null
    const up = (fn: Parameters<typeof updateClass>[1]) => updateClass(courseId, fn)
    return {
      courseId,
      course,
      base: `/c/${courseId}`,
      state,
      me,
      // createPost assigns id `p${nextId}`, so the caller can open the new post right away.
      post: (kind, title, body, anonymous, sectionId = null) => {
        up((s) => rules.createPost(s, me.id, kind, title, body, anonymous, Date.now(), sectionId))
        return Promise.resolve(`p${state.nextId}`)
      },
      reply: (parentId, body, anonymous) => up((s) => rules.createReply(s, me.id, parentId, body, anonymous, Date.now())),
      edit: (postId, body, title) => up((s) => rules.editPost(s, me.id, postId, body, title, Date.now())),
      vote: (postId, value) => up((s) => rules.castVote(s, me.id, postId, value, Date.now())),
      score: (id, score) => up((s) => rules.setOwlScore(s, me.id, id, score, Date.now())),
      pin: (id) => up((s) => rules.togglePin(s, me.id, id)),
      remove: (id) => up((s) => rules.deletePost(s, me.id, id)),
      addEvent: (name, multiplier, hours) =>
        up((s) => rules.addEvent(s, me.id, name, multiplier, Date.now(), Date.now() + hours * 3_600_000)),
      removeEvent: (id) => up((s) => rules.removeEvent(s, me.id, id)),
      addSection: (name) => up((s) => rules.addSection(s, me.id, name)),
      renameSection: (id, name) => up((s) => rules.renameSection(s, me.id, id, name)),
      removeSection: (id) => up((s) => rules.deleteSection(s, me.id, id)),
      setSection: (postId, sectionId) => up((s) => rules.setPostSection(s, me.id, postId, sectionId)),
      feed: async (what) => {
        updateClass(courseId, (s) => rules.feedBear(s, me.id, what))
        return true
      },
      error: null,
      clearError: () => {},
    }
  }, [state, course, me, courseId, updateClass])

  if (!store) return null
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
