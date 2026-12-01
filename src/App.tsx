import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CourseLayout, RequireAuth, RootLayout } from './components/Layout'
import { supabase, supabaseConfigError } from './lib/supabase'
import { BoardHome } from './pages/BoardHome'
import { BoardLayout } from './pages/BoardLayout'
import { HomePage } from './pages/HomePage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { LoginPage } from './pages/LoginPage'
import { NewPostPage } from './pages/NewPostPage'
import { OwlPage } from './pages/OwlPage'
import { PostPage } from './pages/PostPage'
import { ProfilePage } from './pages/ProfilePage'
import { SupabaseProvider } from './store/SupabaseProvider'
import { WorldProvider } from './store/WorldProvider'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 2_000 } } })

/** Real accounts and data when Supabase is configured; in-memory demo data otherwise. */
function DataProvider({ children }: { children: ReactNode }) {
  return supabase ? <SupabaseProvider>{children}</SupabaseProvider> : <WorldProvider>{children}</WorldProvider>
}

/** Shown instead of the app when the Vercel/Vite env vars are present but unusable. */
function ConfigError({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-xl font-extrabold text-bark">Ask the Beary Best isn't set up correctly</h1>
      <p role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{message}</p>
    </div>
  )
}

export default function App() {
  if (supabaseConfigError) return <ConfigError message={supabaseConfigError} />
  return (
    <QueryClientProvider client={queryClient}>
      <DataProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<RootLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RequireAuth />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/c/:courseId" element={<CourseLayout />}>
                  <Route element={<BoardLayout />}>
                    <Route index element={<BoardHome />} />
                    <Route path="new" element={<NewPostPage />} />
                    <Route path="p/:postId" element={<PostPage />} />
                  </Route>
                  <Route path="leaderboard" element={<LeaderboardPage />} />
                  <Route path="u/:userId" element={<ProfilePage />} />
                  <Route path="owl" element={<OwlPage />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </DataProvider>
    </QueryClientProvider>
  )
}
