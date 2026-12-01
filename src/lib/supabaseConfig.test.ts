import { describe, expect, it } from 'vitest'
import { readSupabaseConfig } from './supabaseConfig'

const KEY = 'sb_publishable_ffkeLsSacD5iQ-DsiObk-Q_l-yxLPk-'
const URL_ = 'https://xpbajtymkunldrexqzud.supabase.co'

describe('readSupabaseConfig', () => {
  it('runs the demo when neither variable is set', () => {
    expect(readSupabaseConfig(undefined, undefined)).toEqual({ mode: 'demo' })
    expect(readSupabaseConfig('', '  ')).toEqual({ mode: 'demo' })
  })

  it('accepts good values and tolerates pasted line breaks, spaces and quotes around them', () => {
    expect(readSupabaseConfig(URL_, KEY)).toEqual({ mode: 'live', url: URL_, key: KEY })
    expect(readSupabaseConfig(`${URL_}\n`, `${KEY}\r\n`)).toEqual({ mode: 'live', url: URL_, key: KEY })
    expect(readSupabaseConfig(`"${URL_}"`, `'${KEY}'`)).toEqual({ mode: 'live', url: URL_, key: KEY })
    expect(readSupabaseConfig(`${URL_}/rest/v1/`, KEY)).toMatchObject({ mode: 'live', url: URL_ })
  })

  it('explains a key that would break the request header', () => {
    for (const bad of [`> ${KEY}`, `${KEY} extra`, `sb_publishable_ab\ncd`, 'sb_publishable_ünï']) {
      const r = readSupabaseConfig(URL_, bad)
      expect(r.mode).toBe('error')
      expect(r.mode === 'error' && r.message).toMatch(/ANON_KEY.*invalid characters/)
    }
  })

  it('explains a missing or malformed value', () => {
    expect(readSupabaseConfig(URL_, undefined)).toMatchObject({ mode: 'error', message: expect.stringMatching(/ANON_KEY is missing/) })
    expect(readSupabaseConfig(undefined, KEY)).toMatchObject({ mode: 'error', message: expect.stringMatching(/URL is missing/) })
    expect(readSupabaseConfig('not a url', KEY)).toMatchObject({ mode: 'error', message: expect.stringMatching(/not a valid address/) })
    expect(readSupabaseConfig('http://example.com', KEY)).toMatchObject({ mode: 'error', message: expect.stringMatching(/https/) })
  })
})
