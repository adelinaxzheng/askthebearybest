import { useMemo, useState, type ReactNode } from 'react'
import * as rules from '../lib/rules'
import { createSeedState } from '../lib/seed'
import type { State } from '../lib/types'
import { StoreContext, type Store } from './storeContext'

/**
 * In-memory demo store. Every mutation goes through lib/rules.ts, which mirrors the
 * database triggers described in CLAUDE.md, so swapping in Supabase later only
 * replaces this file.
 */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(() => createSeedState(Date.now()))
  const [meId, setMeId] = useState('u-maya')

  const store = useMemo<Store>(() => {
    const me = state.users.find((u) => u.id === meId) ?? state.users[0]
    const update = (fn: (s: State) => State) => setState(fn)
    return {
      state,
      me,
      setCurrentUser: setMeId,
      post: (kind, title, body, anonymous) =>
        update((s) => rules.createPost(s, me.id, kind, title, body, anonymous, Date.now())),
      reply: (parentId, body, anonymous) =>
        update((s) => rules.createReply(s, me.id, parentId, body, anonymous, Date.now())),
      vote: (postId, value) =>
        update((s) => rules.castVote(s, me.id, postId, value, Date.now())),
      score: (id, score) => update((s) => rules.setOwlScore(s, me.id, id, score, Date.now())),
      pin: (id) => update((s) => rules.togglePin(s, me.id, id)),
      remove: (id) => update((s) => rules.deletePost(s, me.id, id)),
      addEvent: (name, multiplier, hours) =>
        update((s) =>
          rules.addEvent(s, me.id, name, multiplier, Date.now(), Date.now() + hours * 3_600_000),
        ),
      removeEvent: (id) => update((s) => rules.removeEvent(s, me.id, id)),
    }
  }, [state, meId])

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
