import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  MapPinned,
  Package,
  Pill,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { fetchAdminOverview } from '../../services/adminService';
import type { AdminOverviewResponse } from '../../types/admin';

export const AdminOverviewPage: React.FC = () => {
  const { token } = useFacilitySession();
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchAdminOverview(token);
    setIsLoading(false);
    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }
    setData(res.data);
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A1628]">Network Overview</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live status across all registered hospitals, clinics, and health centres.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/admin/centres"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <MapPinned className="h-4 w-4" />
            Open Centres Map
          </Link>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-bold text-[#0F766E] uppercase tracking-wider">
                Network Summary
              </p>
              <p className="mt-0.5 text-sm text-[#0A1628]">{data.networkSummary}</p>
            </div>
          </div>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Registered Centres</span>
            <Building2 className="h-4 w-4 text-[#0F766E]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0A1628]">{kpis?.totalCentres ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {kpis?.activeCentres ?? 0} active right now
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Total Usable Units</span>
            <Package className="h-4 w-4 text-[#0F766E]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0A1628]">
            {(kpis?.totalUsableUnits ?? 0).toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {kpis?.nearExpiryBatchesCount ?? 0} batch(es) expiring within 30d
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="flex items-center justify-between text-amber-800">
            <span className="text-xs font-medium">Centres Needing Attention</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-900">
            {kpis?.centresNeedingAttention ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-800">
            {kpis?.expiredBatchesCount ?? 0} expired batch(es) across network
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Active Transfers</span>
            <ArrowLeftRight className="h-4 w-4 text-[#0F766E]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0A1628]">
            {kpis?.activeTransfersCount ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {kpis?.openShortagesCount ?? 0} open shortages · {kpis?.pendingMedicineRequestsCount ?? 0} med requests
          </p>
        </div>
      </div>

      {/* Two-Column Details */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-[#0A1628]">Centres with Stock or Expiry Alerts</h2>
            <Link to="/admin/centres" className="text-xs font-semibold text-[#0F766E] hover:underline">
              Inspect on Map
            </Link>
          </div>
          {!data || data.alertCentres.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              All centres currently have healthy stock and expiry levels.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.alertCentres.map((c) => (
                <Link
                  key={c.id}
                  to={`/admin/centres?selected=${c.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 hover:bg-[#ECFDF5]/40"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0A1628]">{c.facilityName}</p>
                    <p className="text-xs text-slate-500">{c.location}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {c.expiredCount > 0 && (
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-800">
                        {c.expiredCount} expired
                      </span>
                    )}
                    {c.lowStockCount > 0 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                        {c.lowStockCount} low stock
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-[#0A1628]">Recent Network Transfers</h2>
            <Link to="/admin/transfers" className="text-xs font-semibold text-[#0F766E] hover:underline">
              View All
            </Link>
          </div>
          {!data || data.recentTransfers.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No transfers recorded yet.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.recentTransfers.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0A1628]">
                      {t.medicineName} ({t.quantity})
                    </p>
                    <p className="text-xs text-slate-500">
                      {t.fromFacilityName} → {t.toFacilityName}
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold capitalize text-slate-700 border border-slate-200">
                    {t.status.replace(/_/g, ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {(kpis?.pendingMedicineRequestsCount ?? 0) > 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-sky-200 bg-sky-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5 text-sm text-sky-900">
            <Pill className="h-4 w-4 text-sky-700" />
            <span>
              <strong>{kpis?.pendingMedicineRequestsCount}</strong> new medicine request(s) waiting for your approval.
            </span>
          </div>
          <Link
            to="/admin/medicines"
            className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
          >
            Review Requests
          </Link>
        </div>
      )}
    </div>
  );
};
