import type { PostKind } from './types'

export const KIND_LABEL: Record<PostKind, string> = {
  question: 'Question',
  answer: 'Answer',
  post: 'Post',
  comment: 'Comment',
  reply: 'Reply',
  announcement: 'Announcement',
}

/** Tailwind classes for the small kind badge. */
export const KIND_BADGE: Record<PostKind, string> = {
  question: 'bg-river/15 text-river',
  answer: 'bg-river/15 text-river',
  post: 'bg-moss/15 text-moss',
  comment: 'bg-moss/15 text-moss',
  reply: 'bg-moss/15 text-moss',
  announcement: 'bg-honey/50 text-bark-dark',
}

/** Copy for each audience: students have bears to feed, owls don't. */
export const REWARD_HINT = {
  student: {
    question: "Asking earns berries; every answer feeds a classmate's bear.",
    post: 'General posts are for chatting and earn no food.',
    announcement: '',
  },
  owl: {
    question: 'Ask the class. Students feed their bears by answering.',
    post: 'General posts are for chatting and earn no food.',
    announcement: 'Visible to the whole class and pinned to the top. Owls only.',
  },
} as const

/** The prompt shown above the answer/comment box. */
export function replyPrompt(opts: { kind: 'question' | 'post'; ownThread: boolean; isOwl: boolean }) {
  const noun = opts.kind === 'question' ? 'question' : 'post'
  if (opts.ownThread) {
    return {
      title: opts.kind === 'question' ? 'Revise or answer your question' : 'Revise or add to your post',
      placeholder: opts.kind === 'question' ? 'Add your own answer (it earns no fish)' : 'Add to the conversation',
      noun,
    }
  }
  if (opts.kind === 'question') {
    return {
      title: opts.isOwl ? 'Help a student' : 'Help a classmate and feed your bear',
      placeholder: opts.isOwl ? 'Help a student' : 'Help a classmate and feed your bear',
      noun,
    }
  }
  return { title: 'Add a comment', placeholder: 'Join the conversation', noun }
}
