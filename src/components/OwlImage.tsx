import { OWL_NAMES } from '../lib/bear'
import { OwlBadge } from './icons'

// owl-0.png (baby owl) through owl-9.png (wise old owl) live in src/assets/owls/, each on a 140x200
// canvas. If a level's picture is missing, a plain owl icon stands in.
const RATIO = 200 / 140
const sprites = import.meta.glob('../assets/owls/owl-*.png', { eager: true, import: 'default' }) as Record<string, string>

export function OwlImage({ level, size = 120, className = '', alt }: { level: number; size?: number; className?: string; alt?: string }) {
  const src = sprites[`../assets/owls/owl-${level}.png`]
  if (src) {
    return <img src={src} alt={alt ?? OWL_NAMES[level] ?? 'Owl'} width={size} height={size * RATIO} className={`select-none ${className}`} draggable={false} />
  }
  return (
    <div role="img" aria-label={OWL_NAMES[level] ?? 'Owl'} style={{ width: size, height: size * RATIO }} className={`grid place-items-center ${className}`}>
      <OwlBadge className="h-4/5 w-4/5 text-bark" />
    </div>
  )
}
