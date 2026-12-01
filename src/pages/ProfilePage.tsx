import { Link, useParams } from 'react-router-dom'
import { BearCard } from '../components/BearCard'
import { useStore } from '../store/useStore'

export function ProfilePage() {
  const { userId } = useParams()
  const { state, base } = useStore()
  const user = state.users.find((u) => u.id === userId)
  return (
    <div className="mx-auto max-w-sm">
      <Link to={base} className="text-sm font-semibold text-river hover:underline">← Back to board</Link>
      <div className="mt-3">{user ? <BearCard userId={user.id} big /> : <p>User not found.</p>}</div>
    </div>
  )
}
