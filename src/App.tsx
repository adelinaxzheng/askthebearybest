import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { CourseLayout, RootLayout } from './components/Layout'
import { BoardHome } from './pages/BoardHome'
import { BoardLayout } from './pages/BoardLayout'
import { HomePage } from './pages/HomePage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { NewPostPage } from './pages/NewPostPage'
import { OwlPage } from './pages/OwlPage'
import { PostPage } from './pages/PostPage'
import { ProfilePage } from './pages/ProfilePage'
import { WorldProvider } from './store/WorldProvider'

export default function App() {
  return (
    <WorldProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<RootLayout />}>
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
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </WorldProvider>
  )
}
