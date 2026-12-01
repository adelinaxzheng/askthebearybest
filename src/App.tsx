import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { COURSE_ID } from './lib/seed'
import { FeedPage } from './pages/FeedPage'
import { OwlPage } from './pages/OwlPage'
import { PostPage } from './pages/PostPage'
import { ProfilePage } from './pages/ProfilePage'
import { StoreProvider } from './store/StoreProvider'

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Navigate to={`/c/${COURSE_ID}`} replace />} />
            <Route path="/c/:courseId" element={<FeedPage />} />
            <Route path="/c/:courseId/p/:postId" element={<PostPage />} />
            <Route path="/c/:courseId/u/:userId" element={<ProfilePage />} />
            <Route path="/c/:courseId/owl" element={<OwlPage />} />
            <Route path="*" element={<Navigate to={`/c/${COURSE_ID}`} replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  )
}
