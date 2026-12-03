export type Role = 'student' | 'owl'
export type Currency = 'fish' | 'berry'
export type LedgerSource = 'post_question' | 'post_answer' | 'vote' | 'owl_score' | 'seed'

/** A person's membership in ONE class: role and bear are per class. */
export interface User {
  id: string
  name: string
  bearName: string
  role: Role
}

export type PostKind = 'question' | 'answer' | 'post' | 'comment' | 'reply' | 'announcement'
/** Kinds that can start a thread (owls only for announcements). */
export type TopLevelKind = 'question' | 'post' | 'announcement'

export interface Post {
  id: string
  kind: PostKind
  parentId: string | null
  authorId: string
  title?: string
  body: string
  anonymous: boolean
  pinned: boolean
  owlScore: number | null
  deleted: boolean
  createdAt: number
  editedAt?: number
  /** Optional section tag on top-level threads (set up by owls). */
  sectionId?: string | null
}

/** A topic owls set up per class (like Ed categories) to tag threads with. */
export interface Section {
  id: string
  name: string
}

export interface Vote {
  postId: string
  voterId: string
  value: 1 | -1
}

export interface GameEvent {
  id: string
  name: string
  multiplier: number
  startsAt: number
  endsAt: number
}

/** Append-only ledger row. `amount` already includes the multiplier. */
export interface LedgerEntry {
  id: string
  userId: string
  currency: Currency
  source: LedgerSource
  amount: number
  multiplier: number
  postId?: string
  voterId?: string
  createdAt: number
}

export interface Settings {
  lbsPerFish: number
  lbsPerBerry: number
  berriesPerQuestion: number
  berriesPerQuestionUpvote: number
  /** Berries for starting a general post (like berriesPerQuestion for a question). */
  berriesPerPost: number
  fishPerAnswer: number
  fishPerAnswerUpvote: number
  /** Weight (lbs) at which each next bear tier starts. Tier = count of thresholds <= weight. */
  bearTierThresholdsLbs: number[]
  /** Answers to other people's questions that level an owl up one step. */
  answersPerOwlLevel: number
}

/** All data for a single class. Users here are that class's roster. */
export interface State {
  users: User[]
  posts: Post[]
  votes: Vote[]
  events: GameEvent[]
  sections: Section[]
  /** Food earned (earned minus fed is the pantry). In Supabase mode only the viewer's row is filled in. */
  ledger: LedgerEntry[]
  /** Food each student has FED their bear so far: this is what sets weight. */
  fed: Record<string, { fish: number; berries: number }>
  /** False when the database hasn't been upgraded for feeding yet: weight then follows earned food. */
  feeding: boolean
  /** Owls' answer counts from the database (demo mode computes them from posts instead). */
  owlAnswers?: Record<string, number>
  settings: Settings
  nextId: number
}

/** A login identity, independent of any class. */
export interface Person {
  id: string
  name: string
}

export interface Course {
  id: string
  name: string
  joinCode: string
  owlJoinCode: string
}

/** Everything: one State per class, keyed by course id. A person has one bear per class they are in. */
export interface World {
  people: Person[]
  courses: Course[]
  classes: Record<string, State>
}

/** One row on the home screen: a class I'm in, with my bear's totals there. */
export interface ClassSummary {
  course: Course
  role: Role
  bearName: string
  fish: number
  berries: number
  weight: number
  tier: number
  /** Questions with no answers yet. */
  unanswered: number
  /** Earned food not yet fed to the bear. */
  pantryFish: number
  pantryBerries: number
  /** Owls: 0 (baby owl) to 9 (wise old owl). */
  owlLevel: number
}
