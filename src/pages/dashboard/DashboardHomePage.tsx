import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Inbox,
  MapPin,
  Package,
  Pill,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
  Megaphone,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  createEmptyDashboardOverview,
  fetchDashboardOverview,
} from '../../services/dashboardService';
import {
  fetchMyShortages,
  fetchNetworkShortages,
  updateShortageStatus,
} from '../../services/intelligenceProcurementService';
import { PostShortageModal } from '../../components/inventory/PostShortageModal';
import type { AiInsightItem, DashboardOverviewData } from '../../types/dashboard';
import type { MyShortageNeed, NetworkShortageNeed } from '../../types/intelligenceProcurement';

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatTimestamp(isoOrText: string): string {
  if (!isoOrText) return '';
  const date = new Date(isoOrText);
  if (Number.isNaN(date.getTime())) return isoOrText;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInsightBadgeClasses(severity: AiInsightItem['severity']): string {
  switch (severity) {
    case 'critical':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'warning':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'opportunity':
      return 'border-[#A7F3D0] bg-[#ECFDF5] text-[#0F766E]';
    default:
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

export const DashboardHomePage: React.FC = () => {
  const navigate = useNavigate();
  const { token, user, facility, clearSession, setUnreadAlertsCount } = useFacilitySession();

  const [overview, setOverview] = useState<DashboardOverviewData>(() =>
    createEmptyDashboardOverview(facility),
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorBanner, setErrorBanner] = useState<{
    type: 'info' | 'error';
    message: string;
  } | null>(null);

  const loadDashboard = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setErrorBanner(null);

      try {
        const result = await fetchDashboardOverview(token, facility, signal);
        if (signal?.aborted) return;

        setOverview(result.data);
        setUnreadAlertsCount(result.data.pendingActions.unreadAlerts);

        if (!result.ok) {
          if (result.code === 'UNAUTHORIZED') {
            clearSession();
            navigate('/login', {
              replace: true,
              state: { authRequiredMessage: result.message },
            });
            return;
          }

          setErrorBanner({
            type: result.code === 'BACKEND_NOT_CONFIGURED' ? 'info' : 'error',
            message: result.message,
          });
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setErrorBanner({
            type: 'error',
            message: 'Unable to load dashboard metrics right now. Please retry.',
          });
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [token, facility, clearSession, navigate, setUnreadAlertsCount],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const [networkNeeds, setNetworkNeeds] = useState<NetworkShortageNeed[]>([]);
  const [myNeeds, setMyNeeds] = useState<MyShortageNeed[]>([]);
  const [postShortageOpen, setPostShortageOpen] = useState(false);

  const loadShortages = useCallback(async () => {
    if (!token) return;
    const [netRes, myRes] = await Promise.all([
      fetchNetworkShortages(token),
      fetchMyShortages(token),
    ]);
    if (netRes.ok && netRes.data) setNetworkNeeds(netRes.data.items);
    if (myRes.ok && myRes.data) setMyNeeds(myRes.data.items.filter((i) => i.status === 'open'));
  }, [token]);

  useEffect(() => {
    loadShortages();
  }, [loadShortages]);

  const activeFacility = overview.facility ?? facility;
  const facilityName = activeFacility?.name || 'Your Healthcare Facility';
  const facilityLocationParts = [activeFacility?.city, activeFacility?.state].filter(Boolean);
  const facilityLocation =
    facilityLocationParts.length > 0
      ? `${facilityLocationParts.join(', ')}${activeFacility?.pinCode ? ` · ${activeFacility.pinCode}` : ''}`
      : activeFacility?.pinCode
        ? `PIN ${activeFacility.pinCode}`
        : 'Location pending';

  const managerName = user?.fullName || 'Facility Manager';
  const greeting = getTimeOfDayGreeting();

  const { summary, inventoryOverview, consumptionTrends, topConsumed, expiryAlerts, aiInsights, pendingActions, recentActivities } =
    overview;

  const inventoryBreakdownTotal =
    inventoryOverview.inStockCount +
    inventoryOverview.lowStockCount +
    inventoryOverview.criticalStockoutRisks;

  const summaryCards = [
    {
      label: 'Total Medicines',
      value: summary.totalMedicines,
      sublabel: 'Medicines in your stock',
      icon: Pill,
      accentClass: 'bg-[#ECFDF5] text-[#0F766E]',
      link: '/app/inventory',
    },
    {
      label: 'Low Stock Medicines',
      value: summary.lowStockMedicines,
      sublabel: 'Below safety threshold',
      icon: AlertTriangle,
      accentClass:
        summary.lowStockMedicines > 0
          ? 'bg-amber-50 text-amber-700'
          : 'bg-[#F8FAFC] text-slate-600',
      link: '/app/inventory',
    },
    {
      label: 'Near Expiry Batches',
      value: summary.nearExpiryBatches,
      sublabel: 'Expiring within 90 days',
      icon: CalendarClock,
      accentClass:
        summary.nearExpiryBatches > 0
          ? 'bg-red-50 text-red-700'
          : 'bg-[#F8FAFC] text-slate-600',
      link: '/app/expiry',
    },
    {
      label: 'Surplus Medicines',
      value: summary.surplusMedicines,
      sublabel: 'Ready to share nearby',
      icon: ArrowUpRight,
      accentClass: 'bg-[#ECFDF5] text-[#0F766E]',
      link: '/app/redistribution',
    },
  ];

  const expiryRows = [
    {
      label: 'Expired Batches',
      count: expiryAlerts.expired,
      hint: 'Immediate quarantine review',
      badgeClass:
        expiryAlerts.expired > 0 ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-600',
    },
    {
      label: 'Within 30 Days',
      count: expiryAlerts.within30Days,
      hint: 'High-priority FEFO / transfer',
      badgeClass:
        expiryAlerts.within30Days > 0
          ? 'bg-red-50 text-red-700'
          : 'bg-slate-100 text-slate-600',
    },
    {
      label: 'Within 60 Days',
      count: expiryAlerts.within60Days,
      hint: 'Monitor consumption velocity',
      badgeClass:
        expiryAlerts.within60Days > 0
          ? 'bg-amber-50 text-amber-800'
          : 'bg-slate-100 text-slate-600',
    },
    {
      label: 'Within 90 Days',
      count: expiryAlerts.within90Days,
      hint: 'Early redistribution window',
      badgeClass:
        expiryAlerts.within90Days > 0
          ? 'bg-[#ECFDF5] text-[#0F766E]'
          : 'bg-slate-100 text-slate-600',
    },
  ];

  const pendingActionRows = [
    {
      label: 'Incoming Transfer Approvals',
      count: pendingActions.incomingTransfers,
      icon: Inbox,
      path: '/app/transfers',
    },
    {
      label: 'Outgoing Transfer Requests',
      count: pendingActions.outgoingTransfers,
      icon: Send,
      path: '/app/transfers',
    },
    {
      label: 'Pending Procurements',
      count: pendingActions.pendingProcurements,
      icon: ClipboardList,
      path: '/app/procurement',
    },
    {
      label: 'Unread Alerts',
      count: pendingActions.unreadAlerts,
      icon: Bell,
      path: '/app/notifications',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">
            {greeting}, {managerName}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 sm:text-sm">
            <span className="font-semibold text-[#0F766E]">{facilityName}</span>
            <span className="text-slate-300" aria-hidden="true">
              •
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {facilityLocation}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {overview.lastUpdated && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Updated {formatTimestamp(overview.lastUpdated)}
            </span>
          )}
          <button
            type="button"
            onClick={() => loadDashboard()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A1628] transition-colors hover:bg-[#F8FAFC] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#0F766E] ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Today's Plain-English Summary */}
      {!isLoading && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="text-xs leading-relaxed text-[#0A1628] sm:text-sm">
              <p className="font-semibold text-[#0F766E]">Today&apos;s Quick Summary</p>
              <p className="mt-0.5 text-slate-700">
                {summary.totalMedicines === 0
                  ? 'You have not added any medicines yet. Add your starting stock to begin tracking.'
                  : `${facilityName} currently has ${inventoryOverview.totalUnits.toLocaleString()} usable units across ${summary.totalMedicines} medicine(s). ${
                      inventoryOverview.criticalStockoutRisks + summary.lowStockMedicines > 0
                        ? `${inventoryOverview.criticalStockoutRisks + summary.lowStockMedicines} medicine(s) are running low. `
                        : 'All stock levels look healthy. '
                    }${
                      summary.nearExpiryBatches > 0
                        ? `${summary.nearExpiryBatches} batch(es) are expiring soon—use oldest stock first or share extra units.`
                        : 'No batches are expiring soon.'
                    }`}
              </p>
            </div>
          </div>
          <Link
            to="/app/ai-intelligence"
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-[#0A1628] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13233E] sm:self-center"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#6EE7B7]" />
            Ask AI Assistant
          </Link>
        </div>
      )}

      {/* Backend Offline / Unconfigured Banner */}
      {errorBanner && (
        <div
          role="status"
          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-xs leading-relaxed sm:flex-row sm:items-center ${
            errorBanner.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#115E59]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {errorBanner.type === 'error'
                  ? 'Live Dashboard Sync Unavailable'
                  : 'Backend Connection Pending'}
              </p>
              <p className="mt-0.5">{errorBanner.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadDashboard()}
            disabled={isLoading}
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-current/20 bg-white px-3 py-1.5 font-semibold text-[#0A1628] transition-colors hover:bg-slate-50"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Summary Cards */}
      <section aria-label="Facility Summary Metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.label}
                to={card.link}
                className="group rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-[#0F766E]/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-xs font-semibold text-slate-500">
                      {card.label}
                    </p>
                    <p className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0A1628]">
                      {isLoading ? '—' : card.value.toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.accentClass}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>{card.sublabel}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0F766E]" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Section A (Inventory Overview) & Section C (Expiry Alerts) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* A. Inventory Overview */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
                <Boxes className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A1628]">
                  Inventory Overview
                </h2>
                <p className="text-xs text-slate-500">
                  Current unit stock levels and stockout risk posture
                </p>
              </div>
            </div>
            <Link
              to="/app/inventory"
              className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59]"
            >
              Open Inventory
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Total Units</p>
              <p className="mt-1 font-display text-xl font-bold text-[#0A1628]">
                {inventoryOverview.totalUnits.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
              <p className="text-[11px] font-medium text-slate-500">In-Stock SKUs</p>
              <p className="mt-1 font-display text-xl font-bold text-[#0F766E]">
                {inventoryOverview.inStockCount.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Low-Stock SKUs</p>
              <p className="mt-1 font-display text-xl font-bold text-amber-700">
                {inventoryOverview.lowStockCount.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Critical Stockout</p>
              <p className="mt-1 font-display text-xl font-bold text-red-700">
                {inventoryOverview.criticalStockoutRisks.toLocaleString()}
              </p>
            </div>
          </div>

          {inventoryBreakdownTotal > 0 ? (
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Stock Health Distribution</span>
                <span>{inventoryBreakdownTotal.toLocaleString()} tracked SKUs</span>
              </div>
              <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                {inventoryOverview.inStockCount > 0 && (
                  <div
                    className="bg-[#0F766E]"
                    style={{
                      width: `${(inventoryOverview.inStockCount / inventoryBreakdownTotal) * 100}%`,
                    }}
                    title={`In-Stock: ${inventoryOverview.inStockCount}`}
                  />
                )}
                {inventoryOverview.lowStockCount > 0 && (
                  <div
                    className="bg-amber-500"
                    style={{
                      width: `${(inventoryOverview.lowStockCount / inventoryBreakdownTotal) * 100}%`,
                    }}
                    title={`Low Stock: ${inventoryOverview.lowStockCount}`}
                  />
                )}
                {inventoryOverview.criticalStockoutRisks > 0 && (
                  <div
                    className="bg-red-600"
                    style={{
                      width: `${(inventoryOverview.criticalStockoutRisks / inventoryBreakdownTotal) * 100}%`,
                    }}
                    title={`Critical Stockout Risk: ${inventoryOverview.criticalStockoutRisks}`}
                  />
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
                  Healthy Stock
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Low Stock
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
                  Critical Risk
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-4 text-xs text-slate-500">
              <Package className="h-5 w-5 shrink-0 text-slate-400" />
              <span>
                No inventory batches recorded in the database yet. Add initial stock or import
                your facility inventory to track stock health.
              </span>
            </div>
          )}
        </section>

        {/* C. Expiry Alerts */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
                <CalendarClock className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A1628]">
                  Expiry Alerts
                </h2>
                <p className="text-xs text-slate-500">Batches grouped by expiry horizon</p>
              </div>
            </div>
            <Link
              to="/app/expiry"
              className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59]"
            >
              Monitor
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {expiryRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-[#0A1628]">{row.label}</p>
                  <p className="text-xs text-slate-500">{row.hint}</p>
                </div>
                <span
                  className={`inline-flex min-w-10 items-center justify-center rounded-full px-2.5 py-1 font-display text-xs font-bold ${row.badgeClass}`}
                >
                  {row.count.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Section B: Consumption Trends */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A1628]">
                Consumption Trends
              </h2>
              <p className="text-xs text-slate-500">
                Dispensing volume over time and highest-moving medicines
              </p>
            </div>
          </div>
          <Link
            to="/app/forecasting"
            className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59]"
          >
            Demand Forecasting
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Chart */}
          <div className="lg:col-span-8">
            {consumptionTrends.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={consumptionTrends}
                    margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="consumedUnits"
                      name="Consumed Units"
                      stroke="#0F766E"
                      strokeWidth={2}
                      fill="#CCFBF1"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 text-center">
                <TrendingUp className="h-8 w-8 text-slate-300" />
                <p className="mt-2.5 font-display text-sm font-semibold text-[#0A1628]">
                  No consumption history recorded yet
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Once stock dispensing and usage transactions are logged in MySQL, daily or weekly
                  consumption curves will appear here.
                </p>
              </div>
            )}
          </div>

          {/* Top Consumed List */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 lg:col-span-4">
            <h3 className="font-display text-xs font-bold tracking-wider text-slate-600 uppercase">
              Top Consumed Medicines
            </h3>
            {topConsumed.length > 0 ? (
              <ul className="mt-3 divide-y divide-slate-200/80">
                {topConsumed.map((item, index) => (
                  <li
                    key={item.id ?? `${item.medicineName}-${index}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-white font-mono text-[10px] font-bold text-[#0F766E] ring-1 ring-slate-200">
                        {index + 1}
                      </span>
                      <span className="truncate font-medium text-[#0A1628]">
                        {item.medicineName}
                      </span>
                    </div>
                    <span className="shrink-0 font-display font-semibold text-[#0A1628]">
                      {item.totalConsumed.toLocaleString()} {item.unit || 'units'}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex h-44 flex-col items-center justify-center text-center">
                <Pill className="h-6 w-6 text-slate-300" />
                <p className="mt-2 text-xs font-medium text-slate-600">No medicine usage yet</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Top moving SKUs will rank automatically.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Sections D (AI Insights), E (Pending Actions), F (Recent Activities) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* D. AI Insights */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A1628]">AI Insights</h2>
                <p className="text-xs text-slate-500">Automated risk &amp; surplus signals</p>
              </div>
            </div>
            <Link
              to="/app/ai-intelligence"
              className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59]"
            >
              Centre
            </Link>
          </div>

          {aiInsights.length > 0 ? (
            <div className="mt-4 space-y-3">
              {aiInsights.map((insight) => (
                <div
                  key={insight.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${getInsightBadgeClasses(insight.severity)}`}
                    >
                      {insight.severity}
                    </span>
                    {insight.category && (
                      <span className="text-[11px] text-slate-400">{insight.category}</span>
                    )}
                  </div>
                  <p className="mt-2 text-sm font-semibold text-[#0A1628]">{insight.title}</p>
                  {insight.summary && (
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{insight.summary}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-10 text-center">
              <Sparkles className="h-7 w-7 text-slate-300" />
              <p className="mt-2.5 font-display text-sm font-semibold text-[#0A1628]">
                No AI insights generated yet
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Insights will appear once stock batches and consumption patterns are analyzed.
              </p>
            </div>
          )}
        </section>

        {/* E. Pending Actions */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A1628]">
                  Pending Actions
                </h2>
                <p className="text-xs text-slate-500">Approvals and operational queues</p>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {pendingActionRows.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.label}
                  to={action.path}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-3 transition-colors hover:border-[#0F766E]/40 hover:bg-white"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-[#0F766E]" />
                    <span className="text-xs font-medium text-[#0A1628] sm:text-sm">
                      {action.label}
                    </span>
                  </div>
                  <span
                    className={`inline-flex min-w-8 items-center justify-center rounded-full px-2 py-0.5 font-display text-xs font-bold ${
                      action.count > 0
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200'
                    }`}
                  >
                    {action.count.toLocaleString()}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* F. Recent Activities */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
                <Activity className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-semibold text-[#0A1628]">
                  Recent Activities
                </h2>
                <p className="text-xs text-slate-500">Latest facility ledger events</p>
              </div>
            </div>
            <Link
              to="/app/stock-history"
              className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59]"
            >
              History
            </Link>
          </div>

          {recentActivities.length > 0 ? (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentActivities.map((activity) => (
                <li key={activity.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0A1628] sm:text-sm">
                      {activity.title}
                    </p>
                    {activity.timestamp && (
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {formatTimestamp(activity.timestamp)}
                      </span>
                    )}
                  </div>
                  {activity.description && (
                    <p className="mt-0.5 text-xs text-slate-600">{activity.description}</p>
                  )}
                  {activity.actor && (
                    <p className="mt-1 text-[11px] font-medium text-[#0F766E]">
                      By {activity.actor}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-10 text-center">
              <Activity className="h-7 w-7 text-slate-300" />
              <p className="mt-2.5 font-display text-sm font-semibold text-[#0A1628]">
                No recent activity yet
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Stock updates, onboarding imports, and transfer events will appear in this feed.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* G. Network Shortage Needs & Your Facility Requests */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0A1628]">
              Network Shortage Needs Board
            </h2>
            <p className="text-xs text-slate-500">
              Medicines requested by facilities with zero or low stock—matched across the network
              by shared Medicine Code.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPostShortageOpen(true)}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <Megaphone className="h-3.5 w-3.5" />
            Post Shortage Need
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Other Facilities' Open Needs */}
          <div>
            <h3 className="font-display text-xs font-bold tracking-wider text-slate-500 uppercase">
              Other Facilities Seeking Stock ({networkNeeds.length})
            </h3>
            {networkNeeds.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-xs text-slate-500">
                No open shortage needs from other facilities right now.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {networkNeeds.slice(0, 6).map((need) => (
                  <li
                    key={need.id}
                    className={`rounded-xl border p-3.5 text-xs ${
                      need.canHelp
                        ? 'border-[#A7F3D0] bg-[#ECFDF5]/60'
                        : 'border-slate-200 bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0A1628]">{need.medicineName}</p>
                        <p className="text-[11px] text-slate-600">
                          {need.facilityName} · {need.city}, {need.state}
                          {need.medicineCode ? ` · ${need.medicineCode}` : ''}
                        </p>
                      </div>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-800 uppercase border border-amber-200">
                        {need.urgency}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[#0A1628]">
                        Needed: {need.quantityNeeded} {need.unit}
                      </span>
                      {need.canHelp ? (
                        <Link
                          to="/app/transfers"
                          className="inline-flex items-center gap-1 rounded-md bg-[#0F766E] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#115E59]"
                        >
                          You have {need.yourAvailableQty} · Propose Transfer
                        </Link>
                      ) : (
                        <span className="text-[11px] text-slate-500">Not in your stock</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Your Facility's Open Shortage Listings */}
          <div>
            <h3 className="font-display text-xs font-bold tracking-wider text-slate-500 uppercase">
              Your Active Shortage Listings ({myNeeds.length})
            </h3>
            {myNeeds.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-xs text-slate-500">
                No active shortage listings posted by your facility.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {myNeeds.map((mine) => (
                  <li
                    key={mine.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#0A1628]">{mine.medicineName}</p>
                      <p className="text-[11px] text-slate-500">
                        {mine.medicineCode ? `${mine.medicineCode} · ` : ''}
                        Need {mine.quantityNeeded} {mine.unit} ({mine.urgency})
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!token) return;
                          await updateShortageStatus(token, mine.id, 'fulfilled');
                          loadShortages();
                        }}
                        className="rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#D1FAE5]"
                      >
                        Fulfilled
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!token) return;
                          await updateShortageStatus(token, mine.id, 'cancelled');
                          loadShortages();
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {token && (
        <PostShortageModal
          isOpen={postShortageOpen}
          token={token}
          onClose={() => setPostShortageOpen(false)}
          onSuccess={() => {
            loadShortages();
            loadDashboard();
          }}
        />
      )}
    </div>
  );
};

