import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Null until Supabase env vars are configured; the baseline UI runs on in-memory demo data. */
export const supabase = url && anonKey ? createClient(url, anonKey) : null
