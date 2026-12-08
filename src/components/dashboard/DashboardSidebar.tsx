import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  CalendarClock,
  ClipboardList,
  History,
  LayoutDashboard,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  Send,
  Settings,
  Sparkles,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react';
import { MedBridgeLogo } from '../MedBridgeLogo';
import type { DashboardNavGroupId, DashboardNavItem } from '../../types/dashboard';

export interface SidebarNavItemConfig extends DashboardNavItem {
  icon: LucideIcon;
}

export const DASHBOARD_NAV_GROUPS: { id: DashboardNavGroupId; label: string }[] = [
  { id: 'overview', label: 'OVERVIEW' },
  { id: 'inventory', label: 'INVENTORY MANAGEMENT' },
  { id: 'intelligence', label: 'INTELLIGENCE' },
  { id: 'network', label: 'SUPPLY NETWORK' },
  { id: 'other', label: 'OTHER' },
];

export const DASHBOARD_NAV_ITEMS: SidebarNavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/app',
    group: 'overview',
    groupLabel: 'OVERVIEW',
    phaseLabel: 'Phase 1',
    icon: LayoutDashboard,
    description: 'Overview of your current stock, alerts, and recent activity.',
  },
  {
    id: 'inventory',
    label: 'Medicine Inventory',
    path: '/app/inventory',
    group: 'inventory',
    groupLabel: 'INVENTORY MANAGEMENT',
    phaseLabel: 'Phase 2',
    icon: Pill,
    description: 'View and update your medicine stock, batches, and low-stock levels.',
  },
  {
    id: 'stock-history',
    label: 'Stock History',
    path: '/app/stock-history',
    group: 'inventory',
    groupLabel: 'INVENTORY MANAGEMENT',
    phaseLabel: 'Phase 2',
    icon: History,
    description: 'Track medicines added, used, adjusted, or transferred over time.',
  },
  {
    id: 'expiry',
    label: 'Expiry Monitoring',
    path: '/app/expiry',
    group: 'inventory',
    groupLabel: 'INVENTORY MANAGEMENT',
    phaseLabel: 'Phase 2',
    icon: CalendarClock,
    description: 'See medicines expiring within 30, 60, or 90 days so oldest stock is used first.',
  },
  {
    id: 'ai-intelligence',
    label: 'AI Intelligence Centre',
    path: '/app/ai-intelligence',
    group: 'intelligence',
    groupLabel: 'INTELLIGENCE',
    phaseLabel: 'Phase 3',
    icon: Sparkles,
    description: 'Plain-language stock insights, risk alerts, and AI Q&A assistant.',
  },
  {
    id: 'forecasting',
    label: 'Demand Forecasting',
    path: '/app/forecasting',
    group: 'intelligence',
    groupLabel: 'INTELLIGENCE',
    phaseLabel: 'Phase 3',
    icon: TrendingUp,
    description: 'See how fast medicines are being used and when you may run low.',
  },
  {
    id: 'procurement',
    label: 'Procurement Planning',
    path: '/app/procurement',
    group: 'intelligence',
    groupLabel: 'INTELLIGENCE',
    phaseLabel: 'Phase 4',
    icon: ClipboardList,
    description: 'Suggested medicine orders and restock plans for your facility.',
  },
  {
    id: 'network',
    label: 'Facility Network',
    path: '/app/network',
    group: 'network',
    groupLabel: 'SUPPLY NETWORK',
    phaseLabel: 'Phase 5',
    icon: Network,
    description: 'Find nearby hospitals, clinics, and health centres.',
  },
  {
    id: 'redistribution',
    label: 'Surplus & Redistribution',
    path: '/app/redistribution',
    group: 'network',
    groupLabel: 'SUPPLY NETWORK',
    phaseLabel: 'Phase 5',
    icon: ArrowLeftRight,
    description: 'Share extra or near-expiry stock with nearby facilities that need it.',
  },
  {
    id: 'transfers',
    label: 'Transfer Requests',
    path: '/app/transfers',
    group: 'network',
    groupLabel: 'SUPPLY NETWORK',
    phaseLabel: 'Phase 5',
    icon: Send,
    description: 'Approve, send, and confirm medicine transfers between facilities.',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    path: '/app/notifications',
    group: 'other',
    groupLabel: 'OTHER',
    phaseLabel: 'Phase 6',
    icon: Bell,
    description: 'Alerts for low stock, expiring medicines, and transfer updates.',
  },
  {
    id: 'settings',
    label: 'Facility Settings',
    path: '/app/settings',
    group: 'other',
    groupLabel: 'OTHER',
    phaseLabel: 'Phase 6',
    icon: Settings,
    description: 'Update contact details, alert preferences, and your password.',
  },
];

interface DashboardSidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}) => {
  const renderNavContent = (collapsed: boolean, mobile: boolean) => (
    <div className="flex h-full flex-col bg-[#0A1628] text-slate-200">
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-white/10 px-4 ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        {collapsed ? (
          <NavLink to="/app" aria-label="MEDBRIDGE Dashboard" className="flex items-center justify-center">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] font-display text-sm font-bold text-white">
              M
            </div>
          </NavLink>
        ) : (
          <NavLink to="/app" onClick={mobile ? onCloseMobile : undefined} aria-label="MEDBRIDGE Dashboard">
            <MedBridgeLogo variant="light" size="sm" />
          </NavLink>
        )}

        {mobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : !collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Expand button when collapsed on desktop */}
      {collapsed && !mobile && (
        <div className="hidden justify-center border-b border-white/10 py-2.5 lg:flex">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <nav
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        aria-label="Facility Dashboard Navigation"
      >
        {DASHBOARD_NAV_GROUPS.map((group) => {
          const items = DASHBOARD_NAV_ITEMS.filter((item) => item.group === group.id);
          return (
            <div key={group.id}>
              {!collapsed ? (
                <p className="mb-1.5 px-3 font-display text-[10px] font-bold tracking-wider text-slate-400/90 uppercase">
                  {group.label}
                </p>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden="true" />
              )}

              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.path === '/app'}
                        onClick={mobile ? onCloseMobile : undefined}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                            collapsed ? 'justify-center px-2' : ''
                          } ${
                            isActive
                              ? 'bg-[#0F766E] text-white shadow-xs'
                              : 'text-slate-300 hover:bg-white/8 hover:text-white'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Bottom Workspace Version Strip */}
      {!collapsed && (
        <div className="shrink-0 border-t border-white/10 px-4 py-3 text-[11px] text-slate-400">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300">MEDBRIDGE OS</span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#6EE7B7]">
              Live
            </span>
          </div>
          <p className="mt-0.5 text-[10px] text-slate-400">Facility Operations Console</p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200/80 transition-[width] duration-200 lg:block ${
          isCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(isCollapsed, false)}</div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#0A1628]/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col shadow-xl">
            {renderNavContent(false, true)}
          </div>
        </div>
      )}
    </>
  );
};

