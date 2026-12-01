import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CourseLayout, RequireAuth, RootLayout } from './components/Layout'
import { supabase } from './lib/supabase'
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

export default function App() {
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
