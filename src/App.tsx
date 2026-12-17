import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, DataProvider, useAuth } from './data/DataProvider'
import { PomodoroProvider } from './data/PomodoroProvider'
import { ToastProvider } from './components/ui'
import { Layout } from './components/Layout'
import { firebaseConfigured } from './lib/firebase'
import Landing from './pages/Landing'
import Home from './pages/Home'
import Habits from './pages/Habits'
import Tasks from './pages/Tasks'
import Focus from './pages/Focus'
import Stats from './pages/Stats'
import Me from './pages/Me'
import Settings from './pages/Settings'
import Friends from './pages/Friends'
import FriendReef from './pages/FriendReef'
import Encouragements from './pages/Encouragements'
import PublicReef from './pages/PublicReef'
import Reef3DPage from './pages/Reef3DPage'

export default function App() {
  if (!firebaseConfigured) return <MissingConfig />
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes>
          {/* 公開礁頁面：不用登入就能看 */}
          <Route path="/r/:shareId" element={<PublicReef />} />
          <Route path="/*" element={<Gate />} />
        </Routes>
      </AuthProvider>
    </ToastProvider>
  )
}

function Gate() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (!user) return <Landing />
  return (
    <DataProvider uid={user.uid}>
      <PomodoroProvider uid={user.uid}>
        <Layout>
          <Routes>
            <Route index element={<Home />} />
            <Route path="habits" element={<Habits />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="focus" element={<Focus />} />
            <Route path="stats" element={<Stats />} />
            <Route path="me" element={<Me />} />
            <Route path="settings" element={<Settings />} />
            <Route path="friends" element={<Friends />} />
            <Route path="friends/:uid" element={<FriendReef />} />
            <Route path="encouragements" element={<Encouragements />} />
            <Route path="reef3d" element={<Reef3DPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </PomodoroProvider>
    </DataProvider>
  )
}

export function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="animate-pulse text-4xl" aria-label="載入中">
        🪸
      </div>
    </div>
  )
}

function MissingConfig() {
  return (
    <div className="mx-auto max-w-md p-8 text-sm leading-relaxed text-cyan-100/80">
      <h1 className="mb-3 text-xl font-semibold text-cyan-50">還沒有設定 Firebase</h1>
      <p>
        請把 <code>.env.example</code> 複製成 <code>.env.local</code>，填入 Firebase 專案的 Web 設定後重新啟動
        <code> npm run dev</code>。
      </p>
    </div>
  )
}
