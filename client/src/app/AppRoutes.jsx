import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Spinner from '../components/common/Spinner';
import ProtectedRoute from '../components/layout/ProtectedRoute';
import { useAuth } from './providers/AuthProvider';

const LoginPage = lazy(() => import('../features/auth/pages/LoginPage'));
const RegisterPage = lazy(() => import('../features/auth/pages/RegisterPage'));
const DashboardPage = lazy(() => import('../features/campaigns/pages/DashboardPage'));
const CreateCampaignPage = lazy(() => import('../features/campaigns/pages/CreateCampaignPage'));
const CampaignDetailsPage = lazy(() => import('../features/campaigns/pages/CampaignDetailsPage'));
const LaunchedCampaignsPage = lazy(() => import('../features/launch/pages/LaunchedCampaignsPage'));

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <Spinner label="Loading page..." />
    </div>
  );
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Loading workspace..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <LoginPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnlyRoute>
              <RegisterPage />
            </PublicOnlyRoute>
          }
        />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['MARKETING_USER']} />}>
          <Route path="/campaigns/new" element={<CreateCampaignPage />} />
          <Route path="/campaigns/launched" element={<LaunchedCampaignsPage />} />
          <Route path="/campaigns/:id" element={<CampaignDetailsPage />} />
        </Route>

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}
