import { OWL_NAMES } from '../lib/bear'
import { OwlBadge } from './icons'

// Drop owl-0.png (baby owl) through owl-9.png (wise old owl) into src/assets/owls/.
// Until a level has a picture, a plain owl icon stands in.
const sprites = import.meta.glob('../assets/owls/owl-*.png', { eager: true, import: 'default' }) as Record<string, string>

export function OwlImage({ level, size = 120, className = '' }: { level: number; size?: number; className?: string }) {
  const src = sprites[`../assets/owls/owl-${level}.png`]
  if (src) {
    return <img src={src} alt={OWL_NAMES[level] ?? 'Owl'} width={size} height={(size * 150) / 160} className={`select-none ${className}`} draggable={false} />
  }
  return (
    <div role="img" aria-label={OWL_NAMES[level] ?? 'Owl'} style={{ width: size, height: (size * 150) / 160 }} className={`grid place-items-center ${className}`}>
      <OwlBadge className="h-4/5 w-4/5 text-bark" />
    </div>
  )
}
