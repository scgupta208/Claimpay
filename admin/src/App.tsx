import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { Loading } from './components/ui'
import { useAuth } from './lib/auth'
import AuditLogs from './pages/AuditLogs'
import Categories from './pages/Categories'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Notifications from './pages/Notifications'
import SettlementDetail from './pages/SettlementDetail'
import Settlements from './pages/Settlements'
import TrackedClaims from './pages/TrackedClaims'
import Users from './pages/Users'

function Protected() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  return user ? <Layout /> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Protected />}>
          <Route index element={<Dashboard />} />
          <Route path="settlements" element={<Settlements />} />
          <Route path="tracked-claims" element={<TrackedClaims />} />
          <Route path="users" element={<Users />} />
          <Route path="settlements/categories" element={<Categories />} />
          <Route path="settlements/:id" element={<SettlementDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="admin-settings" element={<AuditLogs />} />
          <Route path="categories" element={<Navigate to="/settlements/categories" replace />} />
          <Route path="audit-logs" element={<Navigate to="/admin-settings" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
