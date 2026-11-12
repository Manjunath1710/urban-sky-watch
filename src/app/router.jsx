import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell.jsx'
import { AdminPage } from '../features/admin/AdminPage.jsx'
import { AuthProvider } from '../features/auth/AuthContext.jsx'
import { LoginPage } from '../features/auth/LoginPage.jsx'
import { ProtectedRoute } from '../features/auth/ProtectedRoute.jsx'
import { RegisterPage } from '../features/auth/RegisterPage.jsx'
import { CommunityPage } from '../features/community/CommunityPage.jsx'
import { DashboardPage } from '../features/dashboard/DashboardPage.jsx'
import { LandingPage } from '../features/landing/LandingPage.jsx'
import { MapPage } from '../features/map/MapPage.jsx'
import { NotFoundPage } from '../features/not-found/NotFoundPage.jsx'
import { ObservePage } from '../features/observations/ObservePage.jsx'
import { SkyPage } from '../features/sky/SkyPage.jsx'

export function AppRouter() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<LandingPage />} />
            <Route path="map" element={<MapPage />} />
            <Route path="community" element={<CommunityPage />} />
            <Route path="sky" element={<SkyPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route
              path="dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="observe"
              element={
                <ProtectedRoute>
                  <ObservePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="admin"
              element={
                <ProtectedRoute>
                  <AdminPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

