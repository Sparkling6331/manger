import { Routes, Route, Navigate } from 'react-router-dom'
import NavBar from './components/NavBar'
import Toaster from './components/Toaster'
import Coach from './components/Coach'
import UpdateBar from './components/UpdateBar'
import Today from './pages/Today'
import History from './pages/History'
import Recipes from './pages/Recipes'
import Weight from './pages/Weight'
import Profile from './pages/Profile'
import Foods from './pages/Foods'
import Help from './pages/Help'

export default function App() {
  return (
    <div className="flex flex-col min-h-dvh">
      <main className="flex-1 overflow-x-clip pb-28">
        <div className="max-w-[640px] mx-auto">
          <Routes>
            <Route path="/" element={<Today />} />
            <Route path="/history" element={<History />} />
            <Route path="/recipes" element={<Recipes />} />
            <Route path="/weight" element={<Weight />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/foods" element={<Foods />} />
            <Route path="/help" element={<Help />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
      <Coach />
      <UpdateBar />
      <NavBar />
      <Toaster />
    </div>
  )
}
