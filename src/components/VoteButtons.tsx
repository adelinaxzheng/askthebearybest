import { myVote, postScore } from '../lib/selectors'
import type { Post } from '../lib/types'
import { useStore } from '../store/useStore'

export function VoteButtons({ post }: { post: Post }) {
  const { state, me, vote } = useStore()
  const mine = myVote(state, post.id, me.id)
  const own = post.authorId === me.id
  const btn = (value: 1 | -1, active: boolean, label: string, glyph: string) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={own}
      title={own ? "You can't vote on your own post" : label}
      onClick={() => vote(post.id, active ? 0 : value)}
      className={`grid h-7 w-7 place-items-center rounded-md text-sm transition disabled:cursor-not-allowed disabled:opacity-30 ${
        active ? 'bg-honey text-bark-dark' : 'text-bark hover:bg-sand'
      }`}
    >
      {glyph}
    </button>
  )
  return (
    <div className="flex w-9 shrink-0 flex-col items-center">
      {btn(1, mine === 1, 'Upvote', '▲')}
      <span className="py-0.5 text-sm font-bold tabular-nums">{postScore(state, post)}</span>
      {btn(-1, mine === -1, 'Downvote', '▼')}
    </div>
  )
}
