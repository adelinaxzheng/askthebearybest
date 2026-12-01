import type { PostKind } from './types'

export const KIND_LABEL: Record<PostKind, string> = {
  question: 'Question',
  answer: 'Answer',
  post: 'Post',
  comment: 'Comment',
  announcement: 'Announcement',
}

/** Tailwind classes for the small kind badge. */
export const KIND_BADGE: Record<PostKind, string> = {
  question: 'bg-river/15 text-river',
  answer: 'bg-river/15 text-river',
  post: 'bg-moss/15 text-moss',
  comment: 'bg-moss/15 text-moss',
  announcement: 'bg-honey/50 text-bark-dark',
}

export const REWARD_HINT = {
  question: 'Asking earns berries; every answer feeds a classmate\'s bear.',
  post: 'General posts are for chatting and earn no food.',
  announcement: 'Visible to the whole class and pinned to the top. Owls only.',
} as const
