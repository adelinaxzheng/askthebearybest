import { describe, expect, it } from 'vitest'
import { readSupabaseConfig } from './supabaseConfig'

const KEY = 'sb_publishable_ffkeLsSacD5iQ-DsiObk-Q_l-yxLPk-'
const URL_ = 'https://xpbajtymkunldrexqzud.supabase.co'
const live = { mode: 'live', url: URL_, key: KEY }

describe('readSupabaseConfig', () => {
  it('runs the demo when neither variable is set', () => {
    expect(readSupabaseConfig(undefined, undefined)).toEqual({ mode: 'demo' })
    expect(readSupabaseConfig('', '  ')).toEqual({ mode: 'demo' })
  })

  it('accepts good values', () => {
    expect(readSupabaseConfig(URL_, KEY)).toEqual(live)
    expect(readSupabaseConfig(`${URL_}/rest/v1/`, KEY)).toMatchObject({ mode: 'live', url: URL_ })
    expect(readSupabaseConfig(URL_, 'eyJhbGciOi.legacy.anon')).toMatchObject({ mode: 'live' }) // legacy JWT anon key
  })

  it('quietly repairs the usual paste baggage', () => {
    const messy = [
      `${KEY}\n`, `${KEY}\r\n`, `  ${KEY}  `, `"${KEY}"`, `'${KEY}'`,
      `> ${KEY}`, `>${KEY}`, `﻿${KEY}`, // BOM
      `${KEY.slice(0, 10)}​${KEY.slice(10)}`, // zero-width space inside
      `${KEY.slice(0, 20)} ${KEY.slice(20)}`, // non-breaking space inside
      KEY.replace(/-/g, '‑'), KEY.replace(/-/g, '–'), // typographic dashes
      `${KEY.slice(0, 22)}\n${KEY.slice(22)}`, // wrapped across two lines
    ]
    for (const raw of messy) expect(readSupabaseConfig(`${URL_}\n`, raw)).toEqual(live)
  })

  it('names the offending character when the key cannot be repaired', () => {
    const r = readSupabaseConfig(URL_, `sb_publishable_café${KEY.slice(15)}`)
    expect(r.mode).toBe('error')
    expect(r.mode === 'error' && r.message).toMatch(/U\+00E9 at position 19/)
    expect(r.mode === 'error' && r.message).not.toContain(KEY)
  })

  it('refuses a secret key and a non-Supabase value', () => {
    expect(readSupabaseConfig(URL_, 'sb_secret_abc123')).toMatchObject({ mode: 'error', message: expect.stringMatching(/SECRET/) })
    expect(readSupabaseConfig(URL_, 'hello')).toMatchObject({ mode: 'error', message: expect.stringMatching(/doesn't look like/) })
  })

  it('explains a missing or malformed value', () => {
    expect(readSupabaseConfig(URL_, undefined)).toMatchObject({ mode: 'error', message: expect.stringMatching(/ANON_KEY is missing/) })
    expect(readSupabaseConfig(undefined, KEY)).toMatchObject({ mode: 'error', message: expect.stringMatching(/URL is missing/) })
    expect(readSupabaseConfig('not a url', KEY)).toMatchObject({ mode: 'error', message: expect.stringMatching(/not a valid address/) })
    expect(readSupabaseConfig('http://example.com', KEY)).toMatchObject({ mode: 'error', message: expect.stringMatching(/https/) })
  })
})
