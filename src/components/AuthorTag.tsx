import { authorBadge, authorLabel } from '../lib/selectors'
import type { Post } from '../lib/types'
import { useStore } from '../store/useStore'
import { BearImage } from './BearImage'
import { OwlImage } from './OwlImage'

/** How big a bear is drawn: a skinny cub (tier 0) at 60% of the slot, the fattest bear (tier 9) filling it. */
const bearPx = (slot: number, tier: number) => Math.round(slot * (0.6 + 0.4 * (tier / 9)))

/**
 * An author's name with their bear (students) or owl (TAs and professors) beside it. Bears are
 * drawn in proportion to the author's weight class, standing on a common baseline.
 */
export function AuthorTag({ post, size = 32 }: { post: Post; size?: number }) {
  const { state, me } = useStore()
  const badge = authorBadge(state, post, me)
  const label = authorLabel(state, post, me)
  const slotH = Math.round((size * 150) / 160)
  return (
    <span className="inline-flex min-w-0 items-center gap-1 align-middle">
      {badge && (
        <span style={{ width: size, height: slotH }} className="-my-1 flex shrink-0 items-end justify-center">
          {badge.kind === 'bear' && <BearImage tier={badge.tier} size={bearPx(size, badge.tier)} alt="" />}
          {badge.kind === 'owl' && <OwlImage level={badge.level} size={Math.round(slotH / (200 / 140))} alt="" />}
          {badge.kind === 'hidden' && <BearImage tier={4} size={bearPx(size, 4)} alt="" className="opacity-50 grayscale" />}
        </span>
      )}
      <span className="truncate">{label}</span>
    </span>
  )
}
