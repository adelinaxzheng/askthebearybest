// Sign-up and sign-in use a username + password. Supabase Auth wants an email, so the app
// derives a private, never-emailed address from the username. Turn off "Confirm email" in
// Supabase (Authentication -> Providers -> Email) so sign-up doesn't wait for a confirmation.

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/
export const MIN_PASSWORD = 6
export const EMAIL_DOMAIN = 'askthebeary.example.com'

export const normalizeUsername = (raw: string) => raw.trim().toLowerCase()
export const usernameToEmail = (username: string) => `${normalizeUsername(username)}@${EMAIL_DOMAIN}`

export function validateSignIn(username: string, password: string): string | null {
  if (!normalizeUsername(username)) return 'Enter your username.'
  if (!password) return 'Enter your password.'
  return null
}

export function validateSignUp(username: string, displayName: string, password: string): string | null {
  if (!USERNAME_RE.test(normalizeUsername(username))) {
    return 'Usernames are 3 to 20 letters, numbers or underscores.'
  }
  const name = displayName.trim()
  if (name.length < 1 || name.length > 40) return 'Display names are 1 to 40 characters.'
  if (password.length < MIN_PASSWORD) return `Passwords need at least ${MIN_PASSWORD} characters.`
  return null
}
