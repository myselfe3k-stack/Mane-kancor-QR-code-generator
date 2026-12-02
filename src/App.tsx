import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout, RequireAuth, RequireFeature } from './components/Layout';
import LoginPage from './pages/LoginPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import HomePage from './pages/HomePage';
import GeneratePage from './pages/GeneratePage';
import ScanPage from './pages/ScanPage';
import AdminLayout from './pages/admin/AdminLayout';
import MasterDataPage from './pages/admin/MasterDataPage';
import CodeKeyPage from './pages/admin/CodeKeyPage';
import ActivityLogPage from './pages/admin/ActivityLogPage';
import SettingsPage from './pages/admin/SettingsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<HomePage />} />
        <Route
          path="generate"
          element={
            <RequireFeature feature="generate">
              <GeneratePage />
            </RequireFeature>
          }
        />
        <Route
          path="scan"
          element={
            <RequireFeature feature="scan">
              <ScanPage />
            </RequireFeature>
          }
        />
        <Route
          path="admin"
          element={
            <RequireFeature feature="admin">
              <AdminLayout />
            </RequireFeature>
          }
        >
          <Route index element={<Navigate to="master-data" replace />} />
          <Route path="master-data" element={<MasterDataPage />} />
          <Route path="code-key" element={<CodeKeyPage />} />
          <Route path="code-upload" element={<Navigate to="/admin/master-data" replace />} />
          <Route path="code-sets" element={<Navigate to="/admin/master-data" replace />} />
          <Route path="users" element={<Navigate to="/admin/settings" replace />} />
          <Route path="devices" element={<Navigate to="/admin/settings?tab=devices" replace />} />
          <Route path="activity" element={<ActivityLogPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
