import { describe, expect, it } from 'vitest'
import { normalizeUsername, usernameToEmail, validateSignIn, validateSignUp } from './auth'

describe('usernames and passwords', () => {
  it('normalizes usernames and derives a stable private email', () => {
    expect(normalizeUsername('  Maya_P ')).toBe('maya_p')
    expect(usernameToEmail(' Maya_P ')).toBe('maya_p@askthebeary.example.com')
  })

  it('validates sign-up fields', () => {
    expect(validateSignUp('maya_p', 'Maya', 'secret1')).toBeNull()
    expect(validateSignUp('MAYA', 'Maya', 'secret1')).toBeNull() // case-insensitive
    expect(validateSignUp('ma', 'Maya', 'secret1')).toMatch(/3 to 20/)
    expect(validateSignUp('has space', 'Maya', 'secret1')).toMatch(/3 to 20/)
    expect(validateSignUp('a'.repeat(21), 'Maya', 'secret1')).toMatch(/3 to 20/)
    expect(validateSignUp('maya', '   ', 'secret1')).toMatch(/Display name/)
    expect(validateSignUp('maya', 'x'.repeat(41), 'secret1')).toMatch(/Display name/)
    expect(validateSignUp('maya', 'Maya', '12345')).toMatch(/at least 6/)
  })

  it('validates sign-in fields', () => {
    expect(validateSignIn('maya', 'pw')).toBeNull()
    expect(validateSignIn(' ', 'pw')).toMatch(/username/)
    expect(validateSignIn('maya', '')).toMatch(/password/)
  })
})
