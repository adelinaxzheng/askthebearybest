export type SupabaseConfig =
  | { mode: 'demo' } // no keys at all: run the in-memory sample-data demo
  | { mode: 'live'; url: string; key: string }
  | { mode: 'error'; message: string }

/** Matching quotes around a pasted value. */
const unquote = (v: string) => v.replace(/^(["'`])([\s\S]*)\1$/, '$2')

/**
 * Pasted values often carry invisible baggage: line breaks, non-breaking or zero-width spaces,
 * typographic dashes that look like "-", a leading ">" from a quoted message. None of it can be
 * part of a real URL or key, so strip it (it would otherwise make the browser throw
 * "Failed to execute 'set' on 'Headers': Invalid value" on every request).
 */
const tidy = (v: string | undefined) =>
  unquote(
    unquote((v ?? '').trim())
      .replace(/[‐-―−]/g, '-')
      .replace(/[\s​-‍⁠﻿]/g, '')
      .replace(/^>+/, ''),
  )

/** Name the first few characters that can't appear in a header, without echoing the key. */
const describeBadChars = (v: string) =>
  [...v]
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !/[\x21-\x7e]/.test(c))
    .slice(0, 3)
    .map(({ c, i }) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')} at position ${i + 1}`)
    .join(', ')

export function readSupabaseConfig(rawUrl: string | undefined, rawKey: string | undefined): SupabaseConfig {
  const url = tidy(rawUrl)
  const key = tidy(rawKey)
  if (!url && !key) return { mode: 'demo' }
  const fix = ' In Vercel, open Settings, Environment Variables, re-enter the value (paste only the value), then redeploy.'
  if (!url) return { mode: 'error', message: `VITE_SUPABASE_URL is missing.${fix}` }
  if (!key) return { mode: 'error', message: `VITE_SUPABASE_ANON_KEY is missing.${fix}` }
  if (/^sb_secret_/.test(key)) {
    return { mode: 'error', message: 'VITE_SUPABASE_ANON_KEY holds a SECRET key. Never put that in a website. Use the publishable key (it starts with "sb_publishable_") and rotate the secret key in Supabase.' }
  }
  if (!/^[\x21-\x7e]+$/.test(key)) {
    return {
      mode: 'error',
      message: `VITE_SUPABASE_ANON_KEY contains characters that aren't allowed (${describeBadChars(key)}; ${key.length} characters in all). Re-type or re-copy it so it holds only the key.${fix}`,
    }
  }
  if (!/^(sb_publishable_|eyJ)/.test(key)) {
    return { mode: 'error', message: `VITE_SUPABASE_ANON_KEY doesn't look like a Supabase publishable key (it starts with "sb_publishable_").${fix}` }
  }
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { mode: 'error', message: `VITE_SUPABASE_URL is not a valid address. It should look like https://your-project.supabase.co.${fix}` }
  }
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') {
    return { mode: 'error', message: `VITE_SUPABASE_URL must start with https://.${fix}` }
  }
  return { mode: 'live', url: parsed.origin, key }
}
