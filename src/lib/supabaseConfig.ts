export type SupabaseConfig =
  | { mode: 'demo' } // no keys at all: run the in-memory sample-data demo
  | { mode: 'live'; url: string; key: string }
  | { mode: 'error'; message: string }

/** Drop surrounding whitespace/line breaks and matching quotes that sneak in when pasting. */
const clean = (v: string | undefined) => (v ?? '').trim().replace(/^(["'`])([\s\S]*)\1$/, '$2').trim()

/**
 * Read and sanity-check the two Vercel/Vite env vars. A stray space, quote or line break in the
 * key makes the browser throw "Failed to execute 'set' on 'Headers': Invalid value" on every
 * request, so catch it here and say what is wrong instead.
 */
export function readSupabaseConfig(rawUrl: string | undefined, rawKey: string | undefined): SupabaseConfig {
  const url = clean(rawUrl)
  const key = clean(rawKey)
  if (!url && !key) return { mode: 'demo' }
  const fix = ' In Vercel, open Settings, Environment Variables, re-enter the value (paste only the value), then redeploy.'
  if (!url) return { mode: 'error', message: `VITE_SUPABASE_URL is missing.${fix}` }
  if (!key) return { mode: 'error', message: `VITE_SUPABASE_ANON_KEY is missing.${fix}` }
  if (!/^[\x21-\x7e]+$/.test(key)) {
    return {
      mode: 'error',
      message:
        'VITE_SUPABASE_ANON_KEY contains spaces, line breaks or other invalid characters. Paste only the key (it starts with "sb_publishable_"), with no quotes, no ">" and no spaces.' + fix,
    }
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
