import { BearCard } from '../components/BearCard'
import { useStore } from '../store/useStore'

/** Right pane when no post is selected. */
export function BoardHome() {
  const { me } = useStore()
  return (
    <div className="mx-auto max-w-sm space-y-3 pt-2">
      <p className="text-center text-sm text-bark/70">
        {me.role === 'owl' ? 'Pick a post on the left to read it, or help a student with an unanswered question.' : 'Pick a post on the left, or answer an unanswered question to feed your bear.'}
      </p>
      <h2 className="text-sm font-bold uppercase tracking-wide text-bark/60">{me.role === 'owl' ? 'You' : 'Your bear'}</h2>
      <BearCard userId={me.id} />
    </div>
  )
}
