import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { FacilitySessionProvider, useFacilitySession } from './context/FacilitySessionContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { SignUpPage } from './pages/SignUpPage';
import { InitialStockPage } from './pages/InitialStockPage';
import { DashboardLayout } from './components/dashboard/DashboardLayout';
import { AdminLayout } from './components/admin/AdminLayout';

const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })),
);
const AdminCentresMapPage = lazy(() =>
  import('./pages/admin/AdminCentresMapPage').then((m) => ({ default: m.AdminCentresMapPage })),
);
const AdminTransfersPage = lazy(() =>
  import('./pages/admin/AdminTransfersPage').then((m) => ({ default: m.AdminTransfersPage })),
);
const AdminMedicinesPage = lazy(() =>
  import('./pages/admin/AdminMedicinesPage').then((m) => ({ default: m.AdminMedicinesPage })),
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
);
const AdminAuditPage = lazy(() =>
  import('./pages/admin/AdminAuditPage').then((m) => ({ default: m.AdminAuditPage })),
);

const DashboardHomePage = lazy(() =>
  import('./pages/dashboard/DashboardHomePage').then((m) => ({ default: m.DashboardHomePage })),
);
const MedicineInventoryPage = lazy(() =>
  import('./pages/dashboard/MedicineInventoryPage').then((m) => ({
    default: m.MedicineInventoryPage,
  })),
);
const StockHistoryPage = lazy(() =>
  import('./pages/dashboard/StockHistoryPage').then((m) => ({ default: m.StockHistoryPage })),
);
const ExpiryMonitoringPage = lazy(() =>
  import('./pages/dashboard/ExpiryMonitoringPage').then((m) => ({
    default: m.ExpiryMonitoringPage,
  })),
);
const DemandForecastingPage = lazy(() =>
  import('./pages/dashboard/DemandForecastingPage').then((m) => ({
    default: m.DemandForecastingPage,
  })),
);
const AiIntelligencePage = lazy(() =>
  import('./pages/dashboard/AiIntelligencePage').then((m) => ({
    default: m.AiIntelligencePage,
  })),
);
const ProcurementPlanningPage = lazy(() =>
  import('./pages/dashboard/ProcurementPlanningPage').then((m) => ({
    default: m.ProcurementPlanningPage,
  })),
);
const FacilityNetworkPage = lazy(() =>
  import('./pages/dashboard/FacilityNetworkPage').then((m) => ({
    default: m.FacilityNetworkPage,
  })),
);
const SurplusRedistributionPage = lazy(() =>
  import('./pages/dashboard/SurplusRedistributionPage').then((m) => ({
    default: m.SurplusRedistributionPage,
  })),
);
const TransferRequestsPage = lazy(() =>
  import('./pages/dashboard/TransferRequestsPage').then((m) => ({
    default: m.TransferRequestsPage,
  })),
);
const NotificationsPage = lazy(() =>
  import('./pages/dashboard/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);
const FacilitySettingsPage = lazy(() =>
  import('./pages/dashboard/FacilitySettingsPage').then((m) => ({
    default: m.FacilitySettingsPage,
  })),
);

const PageLoader: React.FC = () => (
  <div className="flex min-h-[260px] flex-col items-center justify-center text-slate-500">
    <Loader2 className="h-6 w-6 animate-spin text-[#0F766E]" />
    <p className="mt-2 text-xs font-medium">Loading page...</p>
  </div>
);

const ProtectedFacilityRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isHydrating } = useFacilitySession();
  const location = useLocation();

  if (isHydrating) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F7F8] text-[#0A1628]">
        <Loader2 className="h-7 w-7 animate-spin text-[#0F766E]" />
        <p className="mt-3 text-sm font-medium text-slate-600">Opening your facility dashboard...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          authRequiredMessage:
            'Please sign in as a Facility Manager to access the MEDBRIDGE facility dashboard.',
          from: location.pathname,
        }}
      />
    );
  }

  return <>{children}</>;
};

const ProtectedAdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isHydrating, user } = useFacilitySession();
  const location = useLocation();

  if (isHydrating) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F7F8] text-[#0A1628]">
        <Loader2 className="h-7 w-7 animate-spin text-[#0F766E]" />
        <p className="mt-3 text-sm font-medium text-slate-600">Opening admin portal...</p>
      </div>
    );
  }

  if (!isAuthenticated || user?.role !== 'admin') {
    return (
      <Navigate
        to="/login?role=admin"
        replace
        state={{
          authRequiredMessage: 'Please sign in as an Administrator to access the MEDBRIDGE Admin Portal.',
          from: location.pathname,
        }}
      />
    );
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <FacilitySessionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/onboarding/stock" element={<InitialStockPage />} />

          <Route
            path="/app"
            element={
              <ProtectedFacilityRoute>
                <DashboardLayout />
              </ProtectedFacilityRoute>
            }
          >
            <Route
              index
              element={
                <Suspense fallback={<PageLoader />}>
                  <DashboardHomePage />
                </Suspense>
              }
            />
            <Route
              path="inventory"
              element={
                <Suspense fallback={<PageLoader />}>
                  <MedicineInventoryPage />
                </Suspense>
              }
            />
            <Route
              path="stock-history"
              element={
                <Suspense fallback={<PageLoader />}>
                  <StockHistoryPage />
                </Suspense>
              }
            />
            <Route
              path="expiry"
              element={
                <Suspense fallback={<PageLoader />}>
                  <ExpiryMonitoringPage />
                </Suspense>
              }
            />
            <Route
              path="ai-intelligence"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AiIntelligencePage />
                </Suspense>
              }
            />
            <Route
              path="forecasting"
              element={
                <Suspense fallback={<PageLoader />}>
                  <DemandForecastingPage />
                </Suspense>
              }
            />
            <Route
              path="procurement"
              element={
                <Suspense fallback={<PageLoader />}>
                  <ProcurementPlanningPage />
                </Suspense>
              }
            />
            <Route
              path="network"
              element={
                <Suspense fallback={<PageLoader />}>
                  <FacilityNetworkPage />
                </Suspense>
              }
            />
            <Route
              path="redistribution"
              element={
                <Suspense fallback={<PageLoader />}>
                  <SurplusRedistributionPage />
                </Suspense>
              }
            />
            <Route
              path="transfers"
              element={
                <Suspense fallback={<PageLoader />}>
                  <TransferRequestsPage />
                </Suspense>
              }
            />
            <Route
              path="notifications"
              element={
                <Suspense fallback={<PageLoader />}>
                  <NotificationsPage />
                </Suspense>
              }
            />
            <Route
              path="settings"
              element={
                <Suspense fallback={<PageLoader />}>
                  <FacilitySettingsPage />
                </Suspense>
              }
            />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Route>

          <Route
            path="/admin"
            element={
              <ProtectedAdminRoute>
                <AdminLayout />
              </ProtectedAdminRoute>
            }
          >
            <Route
              index
              element={
                <Suspense fallback={<PageLoader />}>
                  <AdminOverviewPage />
                </Suspense>
              }
            />
            <Route
              path="centres"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AdminCentresMapPage />
                </Suspense>
              }
            />
            <Route
              path="transfers"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AdminTransfersPage />
                </Suspense>
              }
            />
            <Route
              path="medicines"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AdminMedicinesPage />
                </Suspense>
              }
            />
            <Route
              path="users"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AdminUsersPage />
                </Suspense>
              }
            />
            <Route
              path="audit"
              element={
                <Suspense fallback={<PageLoader />}>
                  <AdminAuditPage />
                </Suspense>
              }
            />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </FacilitySessionProvider>
  );
};

export default App;
