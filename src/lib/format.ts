export function timeAgo(ts: number, now = Date.now()): string {
  const m = Math.floor((now - ts) / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export function timeLeft(ts: number, now = Date.now()): string {
  const h = Math.max(0, Math.ceil((ts - now) / 3_600_000))
  return h >= 48 ? `${Math.round(h / 24)} days` : `${h}h`
}

export const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
