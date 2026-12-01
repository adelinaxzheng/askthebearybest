import { myVote, postScore } from '../lib/selectors'
import type { Post } from '../lib/types'
import { useStore } from '../store/useStore'

/**
 * ▲ always adds 1 to the score and ▼ always subtracts 1, one step at a time.
 * Each person's own vote stays between -1 and +1, so ▲ is disabled once you've
 * upvoted (click ▼ to undo) and ▼ is disabled once you've downvoted.
 */
export function VoteButtons({ post }: { post: Post }) {
  const { state, me, vote } = useStore()
  const mine = myVote(state, post.id, me.id)
  const own = post.authorId === me.id

  const btn = (dir: 1 | -1, glyph: string, label: string, atLimit: boolean) => {
    const disabled = own || atLimit
    const title = own
      ? "You can't vote on your own post"
      : atLimit
        ? `You've already ${dir === 1 ? 'upvoted' : 'downvoted'}. Use the other arrow to undo.`
        : label
    return (
      <button
        type="button"
        aria-label={label}
        aria-pressed={atLimit}
        disabled={disabled}
        title={title}
        onClick={() => vote(post.id, (mine + dir) as 1 | -1 | 0)}
        className={`grid h-7 w-7 place-items-center rounded-md text-sm transition disabled:cursor-not-allowed ${
          atLimit ? 'bg-honey text-bark-dark' : 'text-bark hover:bg-sand disabled:opacity-30'
        }`}
      >
        {glyph}
      </button>
    )
  }

  return (
    <div className="flex w-9 shrink-0 flex-col items-center">
      {btn(1, '▲', 'Upvote (+1)', mine === 1)}
      <span className="py-0.5 text-sm font-bold tabular-nums" aria-live="polite">
        {postScore(state, post)}
      </span>
      {btn(-1, '▼', 'Downvote (-1)', mine === -1)}
    </div>
  )
}
