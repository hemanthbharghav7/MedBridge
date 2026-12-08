import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  ChevronDown,
  LogOut,
  MapPin,
  Menu,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { logoutAccount } from '../../services/authService';
import { DASHBOARD_NAV_ITEMS } from './DashboardSidebar';

interface DashboardTopBarProps {
  onOpenMobileMenu: () => void;
}

export const DashboardTopBar: React.FC<DashboardTopBarProps> = ({ onOpenMobileMenu }) => {
  const navigate = useNavigate();
  const { user, facility, unreadAlertsCount, clearSession } = useFacilitySession();

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setIsSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setIsProfileOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchOpen(false);
        setIsProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return DASHBOARD_NAV_ITEMS.slice(0, 6);
    return DASHBOARD_NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.groupLabel.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q)),
    );
  }, [searchQuery]);

  const handleModuleJump = (path: string) => {
    const trimmed = searchQuery.trim();
    setIsSearchOpen(false);
    setSearchQuery('');
    if (trimmed && path === '/app/inventory') {
      navigate(`${path}?q=${encodeURIComponent(trimmed)}`);
      return;
    }
    navigate(path);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    if (filteredModules.length > 0) {
      handleModuleJump(filteredModules[0].path);
    } else {
      setIsSearchOpen(false);
      navigate(`/app/inventory?q=${encodeURIComponent(trimmed)}`);
    }
  };

  const handleLogout = async () => {
    setIsProfileOpen(false);
    await logoutAccount();
    clearSession();
    navigate('/login', { replace: true });
  };

  const facilityName = facility?.name || 'Healthcare Facility';
  const facilityLocationParts = [facility?.city, facility?.state].filter(Boolean).join(', ');
  const facilityLocation = facilityLocationParts
    ? `${facilityLocationParts}${facility?.pinCode ? ` · ${facility.pinCode}` : ''}`
    : facility?.pinCode
      ? `PIN ${facility.pinCode}`
      : 'Location not specified';

  const roleLabel = user?.role === 'admin' ? 'Administrator' : 'Facility Manager';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Mobile Drawer Trigger + Facility Identity */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="inline-flex rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#0A1628] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <span className="truncate font-display text-sm font-semibold text-[#0A1628]">
                {facilityName}
              </span>
            </div>
            <div className="hidden items-center gap-1 text-xs text-slate-500 sm:flex">
              <MapPin className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="truncate">{facilityLocation}</span>
            </div>
          </div>
        </div>

        {/* Center: Global Search & Quick Module Jump */}
        <div ref={searchRef} className="relative hidden max-w-md flex-1 md:block">
          <form onSubmit={handleSearchSubmit}>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setIsSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              placeholder="Quick jump to module or search..."
              aria-label="Search modules or pass query"
              className="w-full rounded-lg border border-slate-200 bg-[#F8FAFC] py-2 pl-9 pr-8 text-xs text-[#0A1628] placeholder:text-slate-400 focus:border-[#0F766E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>

          {isSearchOpen && (
            <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
              <div className="border-b border-slate-100 px-3 py-2 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                {searchQuery.trim() ? 'Matching Modules' : 'Quick Module Jump'}
              </div>
              {filteredModules.length > 0 ? (
                <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                  {filteredModules.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleModuleJump(item.path)}
                          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F8FAFC]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#ECFDF5] text-[#0F766E]">
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#0A1628]">
                                {item.label}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {item.groupLabel}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                            {item.phaseLabel}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="px-3.5 py-4 text-xs text-slate-500">
                  No modules match &ldquo;{searchQuery.trim()}&rdquo;. Press Enter to search
                  inventory.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Notifications, User Profile Pill, Logout */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            to="/app/notifications"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#0A1628]"
            aria-label={`Notifications (${unreadAlertsCount} unread)`}
            title="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadAlertsCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0F766E] px-1 text-[10px] font-bold text-white">
                {unreadAlertsCount > 99 ? '99+' : unreadAlertsCount}
              </span>
            )}
          </Link>

          {/* Profile Dropdown Pill */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => setIsProfileOpen((prev) => !prev)}
              aria-expanded={isProfileOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 text-left transition-colors hover:border-slate-300 hover:bg-white"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0A1628] text-xs font-semibold text-white">
                <User className="h-3.5 w-3.5" />
              </span>
              <div className="hidden leading-tight sm:block">
                <p className="max-w-[140px] truncate text-xs font-semibold text-[#0A1628]">
                  {user?.fullName || 'Facility Manager'}
                </p>
                <p className="text-[10px] font-medium text-[#0F766E]">{roleLabel}</p>
              </div>
              <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
            </button>

            {isProfileOpen && (
              <div
                role="menu"
                className="absolute right-0 z-40 mt-1.5 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
              >
                <div className="border-b border-slate-100 px-3.5 py-2.5">
                  <p className="truncate text-xs font-semibold text-[#0A1628]">
                    {user?.fullName || 'Facility Manager'}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
                  <span className="mt-1 inline-block rounded bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                    {roleLabel}
                  </span>
                </div>

                <Link
                  to="/app/settings"
                  role="menuitem"
                  onClick={() => setIsProfileOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 transition-colors hover:bg-[#F8FAFC] hover:text-[#0A1628]"
                >
                  <Settings className="h-3.5 w-3.5 text-slate-400" />
                  <span>Facility Settings</span>
                </Link>

                <Link
                  to="/app/notifications"
                  role="menuitem"
                  onClick={() => setIsProfileOpen(false)}
                  className="flex items-center justify-between px-3.5 py-2 text-xs text-slate-700 transition-colors hover:bg-[#F8FAFC] hover:text-[#0A1628]"
                >
                  <span className="flex items-center gap-2.5">
                    <Bell className="h-3.5 w-3.5 text-slate-400" />
                    <span>Notifications</span>
                  </span>
                  {unreadAlertsCount > 0 && (
                    <span className="rounded-full bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                      {unreadAlertsCount}
                    </span>
                  )}
                </Link>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-red-600 transition-colors hover:bg-red-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>

          {/* Explicit Logout Button */}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            title="Logout"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
};

