import { createClient } from '@supabase/supabase-js'
import { readSupabaseConfig } from './supabaseConfig'

const config = readSupabaseConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

/** Null in demo mode (no keys) or when the keys are misconfigured (see supabaseConfigError). */
export const supabase = config.mode === 'live' ? createClient(config.url, config.key) : null

/** Set when the env vars are present but unusable, so the app can explain instead of crashing. */
export const supabaseConfigError = config.mode === 'error' ? config.message : null
