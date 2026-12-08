import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  Pill,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { MedBridgeLogo } from '../MedBridgeLogo';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { logoutAccount } from '../../services/authService';

const ADMIN_NAV_ITEMS = [
  { label: 'Network Overview', path: '/admin', icon: LayoutDashboard, end: true },
  { label: 'Centres Map & Stock', path: '/admin/centres', icon: MapPinned, end: false },
  { label: 'Transfers & Shortages', path: '/admin/transfers', icon: ArrowLeftRight, end: false },
  { label: 'Medicines & Requests', path: '/admin/medicines', icon: Pill, end: false },
  { label: 'Centres & Users', path: '/admin/users', icon: Users, end: false },
  { label: 'Activity Logs', path: '/admin/audit', icon: Activity, end: false },
];

export const AdminLayout: React.FC = () => {
  const { user, clearSession } = useFacilitySession();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logoutAccount();
    clearSession();
    navigate('/login?role=admin', { replace: true });
  };

  const renderNav = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[#0A1628] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <div className="flex items-center gap-2">
          <MedBridgeLogo size="sm" />
          <span className="rounded bg-[#0F766E]/30 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#6EE7B7] uppercase">
            Admin
          </span>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {ADMIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={() => isMobile && setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 text-xs">
        <div className="flex items-center gap-2 text-[#6EE7B7]">
          <ShieldCheck className="h-4 w-4" />
          <span className="font-semibold">MEDBRIDGE Admin</span>
        </div>
        <p className="mt-1 truncate text-[11px] text-slate-400">{user?.email}</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F7F8] text-[#0A1628]">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{renderNav(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0A1628]/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw]">{renderNav(true)}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <p className="text-sm font-bold text-[#0A1628]">Network Administration Console</p>
              <p className="text-[11px] text-slate-500">
                Monitor all centres, live stock, transfers, and approvals
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-medium text-slate-600 sm:inline">
              {user?.fullName || 'Administrator'}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
