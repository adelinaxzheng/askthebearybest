import type { SupabaseClient } from '@supabase/supabase-js'
import type { GameEvent, LedgerEntry, Post, PostKind, Section, Settings, State, User, Vote } from './types'

// Row shapes as PostgREST returns them (numerics may arrive as numbers or strings).
type Num = number | string
export interface EnrollmentRow {
  user_id: string
  role: 'student' | 'owl'
  bear_name: string
  profiles: { display_name: string } | { display_name: string }[] | null
}
export interface PostRow {
  id: string
  kind: PostKind
  parent_id: string | null
  author_id: string | null
  title: string | null
  body: string
  anonymous: boolean
  pinned: boolean
  section_id: string | null
  owl_score: number | null
  edited_at: string | null
  created_at: string
}
export interface VoteRow { post_id: string; voter_id: string; value: number }
export interface EventRow { id: string; name: string; multiplier: Num; starts_at: string; ends_at: string }
export interface SectionRow { id: string; name: string }
export interface SettingsRow {
  lbs_per_fish: Num
  lbs_per_berry: Num
  berries_per_question: Num
  berries_per_question_upvote: Num
  berries_per_post?: Num // absent until the post-berry migration is applied
  fish_per_answer: Num
  fish_per_answer_upvote: Num
  bear_tier_thresholds_lbs: number[]
  answers_per_owl_level?: Num // absent until the owl-levels migration is applied
}
/** Food FED to each bear (before the feeding migration this view held earned food instead). */
export interface StatsRow { user_id: string; fish_total: Num; berry_total: Num }
export interface OwlStatsRow { user_id: string; answers: number }

export interface ClassRows {
  enrollments: EnrollmentRow[]
  posts: PostRow[]
  votes: VoteRow[]
  events: EventRow[]
  sections: SectionRow[]
  settings: SettingsRow
  stats: StatsRow[]
  /** The viewer's own unfed food; null until the feeding migration has been applied. */
  pantry: { fish: Num; berries: Num } | null
  /** Owls' answer counts; null until the owl-levels migration has been applied. */
  owlStats: OwlStatsRow[] | null
  viewerId: string
}

const nameOf = (p: EnrollmentRow['profiles']) => (Array.isArray(p) ? p[0]?.display_name : p?.display_name) ?? 'Unknown'

/**
 * Turn database rows into the same State the demo store uses, so every page works unchanged.
 * Clients can't read the ledger (it would reveal who wrote anonymous questions), so each
 * person's totals from bear_stats become one aggregate ledger entry per currency.
 */
export function buildClassState(r: ClassRows): State {
  const users: User[] = r.enrollments.map((e) => ({
    id: e.user_id,
    name: nameOf(e.profiles),
    bearName: e.bear_name,
    role: e.role,
  }))
  const posts: Post[] = r.posts.map((p) => ({
    id: p.id,
    kind: p.kind,
    parentId: p.parent_id,
    authorId: p.author_id ?? '', // hidden (null) for other people's anonymous posts
    title: p.title ?? undefined,
    body: p.body,
    anonymous: p.anonymous,
    pinned: p.pinned,
    owlScore: p.owl_score,
    deleted: false,
    createdAt: Date.parse(p.created_at),
    editedAt: p.edited_at ? Date.parse(p.edited_at) : undefined,
    sectionId: p.section_id,
  }))
  const votes: Vote[] = r.votes.map((v) => ({ postId: v.post_id, voterId: v.voter_id, value: v.value === -1 ? -1 : 1 }))
  const events: GameEvent[] = r.events.map((e) => ({
    id: e.id,
    name: e.name,
    multiplier: Number(e.multiplier),
    startsAt: Date.parse(e.starts_at),
    endsAt: Date.parse(e.ends_at),
  }))
  const sections: Section[] = r.sections.map((s) => ({ id: s.id, name: s.name }))
  // Weight comes from FED food, which is public. Earned food is private: only the viewer's own
  // earnings exist here (fed + pantry), as one aggregate entry per currency, so the pantry works.
  const fed: State['fed'] = {}
  for (const s of r.stats) fed[s.user_id] = { fish: Number(s.fish_total), berries: Number(s.berry_total) }
  const mine = fed[r.viewerId] ?? { fish: 0, berries: 0 }
  const ledger: LedgerEntry[] = r.pantry
    ? [
        { id: `fish-${r.viewerId}`, userId: r.viewerId, currency: 'fish', source: 'seed', amount: mine.fish + Number(r.pantry.fish), multiplier: 1, createdAt: 0 },
        { id: `berry-${r.viewerId}`, userId: r.viewerId, currency: 'berry', source: 'seed', amount: mine.berries + Number(r.pantry.berries), multiplier: 1, createdAt: 0 },
      ]
    : []
  const st = r.settings
  const settings: Settings = {
    lbsPerFish: Number(st.lbs_per_fish),
    lbsPerBerry: Number(st.lbs_per_berry),
    berriesPerQuestion: Number(st.berries_per_question),
    berriesPerQuestionUpvote: Number(st.berries_per_question_upvote),
    berriesPerPost: Number(st.berries_per_post ?? 1),
    fishPerAnswer: Number(st.fish_per_answer),
    fishPerAnswerUpvote: Number(st.fish_per_answer_upvote),
    bearTierThresholdsLbs: st.bear_tier_thresholds_lbs.map(Number),
    answersPerOwlLevel: Number(st.answers_per_owl_level ?? 2),
  }
  const owlAnswers = r.owlStats ? Object.fromEntries(r.owlStats.map((o) => [o.user_id, o.answers])) : undefined
  return { users, posts, votes, events, sections, ledger, fed, feeding: r.pantry !== null, owlAnswers, settings, nextId: 0 }
}

/** Optional features (feeding, owl levels) come from newer migrations: if one isn't there yet, skip it. */
async function optional<T>(query: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T | null> {
  const { data, error } = await query
  if (error) {
    console.warn(`${what} unavailable (has its migration been applied?): ${error.message}`)
    return null
  }
  return data
}

/** Fetch everything one class needs. RLS limits each query to classes the user is in. */
export async function loadClass(sb: SupabaseClient, courseId: string, viewerId: string): Promise<State> {
  const [enrollments, posts, votes, events, sections, settings, stats, pantry, owlStats] = await Promise.all([
    sb.from('enrollments').select('user_id, role, bear_name, profiles(display_name)').eq('course_id', courseId),
    sb.from('posts_public').select('*').eq('course_id', courseId).order('created_at'),
    sb.from('votes').select('post_id, voter_id, value').eq('course_id', courseId),
    sb.from('events').select('id, name, multiplier, starts_at, ends_at').eq('course_id', courseId),
    sb.from('sections').select('id, name').eq('course_id', courseId).order('name'),
    sb.from('course_settings').select('*').eq('course_id', courseId).single(),
    sb.from('bear_stats').select('user_id, fish_total, berry_total').eq('course_id', courseId),
    optional(sb.rpc('my_pantry', { p_course: courseId }), 'Feeding'),
    optional(sb.from('owl_stats').select('user_id, answers').eq('course_id', courseId), 'Owl levels'),
  ])
  for (const res of [enrollments, posts, votes, events, sections, settings, stats]) {
    if (res.error) throw new Error(res.error.message)
  }
  const pantryRow = (pantry as { fish: Num; berries: Num }[] | null)?.[0] ?? null
  return buildClassState({
    enrollments: (enrollments.data ?? []) as unknown as EnrollmentRow[],
    posts: (posts.data ?? []) as PostRow[],
    votes: (votes.data ?? []) as VoteRow[],
    events: (events.data ?? []) as EventRow[],
    sections: (sections.data ?? []) as SectionRow[],
    settings: settings.data as SettingsRow,
    stats: (stats.data ?? []) as StatsRow[],
    // A student with no pantry row (not enrolled yet) still counts as "feeding is available".
    pantry: pantry === null ? null : (pantryRow ?? { fish: 0, berries: 0 }),
    owlStats: owlStats as OwlStatsRow[] | null,
    viewerId,
  })
}
