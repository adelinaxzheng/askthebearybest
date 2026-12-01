export function FishIcon({ className = 'h-4 w-4', filled = true }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M2 12c3.2-4.6 8-6.4 12-4.2l2.4 1.4L21.5 6l-1.7 6 1.7 6-5.1-3.2-2.4 1.4C10 18.4 5.2 16.6 2 12z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="7.5" cy="11" r="1" fill={filled ? '#fff' : 'currentColor'} />
    </svg>
  )
}

export function HomeIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v9.5h4.5V14h4v5.5h4.5V10" />
    </svg>
  )
}

export function BerryIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="9" cy="14" r="5" fill="currentColor" />
      <circle cx="16" cy="14" r="5" fill="currentColor" />
      <circle cx="12.5" cy="9" r="5" fill="currentColor" />
      <path d="M12 4c0-1.5 1-2.5 3-2.5" stroke="#5f7d4e" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function OwlBadge({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M5 4l3 2h8l3-2v9a7 7 0 01-14 0z" fill="currentColor" />
      <circle cx="9" cy="10" r="2.2" fill="#fff" />
      <circle cx="15" cy="10" r="2.2" fill="#fff" />
      <circle cx="9" cy="10" r="1" fill="#4a2c17" />
      <circle cx="15" cy="10" r="1" fill="#4a2c17" />
      <path d="M12 12l-1.2 2h2.4z" fill="#f2b94b" />
    </svg>
  )
}
