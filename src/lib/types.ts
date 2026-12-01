export type Role = 'student' | 'owl'
export type Currency = 'fish' | 'berry'
export type LedgerSource = 'post_question' | 'post_answer' | 'vote' | 'owl_score' | 'seed'

export interface User {
  id: string
  name: string
  bearName: string
  role: Role
}

export type PostKind = 'question' | 'answer' | 'post' | 'comment' | 'announcement'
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
  fishPerAnswer: number
  fishPerAnswerUpvote: number
  /** Weight (lbs) at which each next bear tier starts. Tier = count of thresholds <= weight. */
  bearTierThresholdsLbs: number[]
}

export interface State {
  users: User[]
  posts: Post[]
  votes: Vote[]
  events: GameEvent[]
  ledger: LedgerEntry[]
  settings: Settings
  nextId: number
}
