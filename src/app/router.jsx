import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell.jsx'
import { AdminPage } from '../features/admin/AdminPage.jsx'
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
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<LandingPage />} />
          <Route path="map" element={<MapPage />} />
          <Route path="community" element={<CommunityPage />} />
          <Route path="sky" element={<SkyPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="observe" element={<ObservePage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
