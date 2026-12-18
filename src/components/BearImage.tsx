import { TIER_NAMES } from '../lib/bear'

const sprites = import.meta.glob('../assets/bears/bear-*.png', {
  eager: true,
  import: 'default',
}) as Record<string, string>

const spriteFor = (tier: number) => sprites[`../assets/bears/bear-${tier}.png`]

export function BearImage({ tier, size = 120, className = '', alt }: { tier: number; size?: number; className?: string; alt?: string }) {
  return (
    <img
      src={spriteFor(tier)}
      alt={alt ?? TIER_NAMES[tier] ?? 'Bear'}
      width={size}
      height={(size * 150) / 160}
      className={`select-none ${className}`}
      draggable={false}
    />
  )
}
