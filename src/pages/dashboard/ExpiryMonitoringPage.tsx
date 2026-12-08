import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Search,
  Sparkles,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ArrowLeftRight,
  Ban,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  fetchExpiryMonitoring,
  writeOffExpiredBatch,
} from '../../services/expiryForecastService';
import type { ExpiryBatchItem, ExpirySummary } from '../../types/expiryForecast';

const BUCKET_TABS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Batches' },
  { id: 'expired', label: 'Expired' },
  { id: 'within_30', label: '≤ 30 Days' },
  { id: 'within_60', label: '31–60 Days' },
  { id: 'within_90', label: '61–90 Days' },
  { id: 'safe', label: 'Safe (> 90d)' },
];

const BUCKET_BADGE: Record<string, { label: string; classes: string }> = {
  expired: { label: 'Expired', classes: 'bg-red-50 text-red-700 border-red-200' },
  within_30: { label: '≤ 30 Days', classes: 'bg-red-50 text-red-700 border-red-200' },
  within_60: { label: '31–60 Days', classes: 'bg-amber-50 text-amber-800 border-amber-200' },
  within_90: { label: '61–90 Days', classes: 'bg-blue-50 text-[#0A1628] border-blue-200' },
  safe: { label: 'Safe (> 90d)', classes: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]' },
};

export const ExpiryMonitoringPage: React.FC = () => {
  const { token } = useFacilitySession();

  const [bucket, setBucket] = useState('all');
  const [search, setSearch] = useState('');
  const [summary, setSummary] = useState<ExpirySummary>({
    totalActiveBatches: 0,
    expired: 0,
    within30: 0,
    within60: 0,
    within90: 0,
    safe: 0,
    redistributableCount: 0,
  });
  const [items, setItems] = useState<ExpiryBatchItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [writingOffId, setWritingOffId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchExpiryMonitoring(token, { bucket, search });
    setIsLoading(false);

    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }

    setSummary(res.data.summary);
    setItems(res.data.items);
  }, [token, bucket, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadData();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const handleWriteOff = async (batch: ExpiryBatchItem) => {
    if (!token) return;
    setError(null);
    setStatusNote(null);
    setWritingOffId(batch.batchId);
    const res = await writeOffExpiredBatch(token, batch.batchId);
    setWritingOffId(null);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setStatusNote(res.message);
    loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">
            Expiry Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track batch shelf-life across 30, 60, and 90-day horizons with FEFO priority and safe
            redistribution eligibility.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A1628] hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* 5 Expiry Window Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => setBucket('expired')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            bucket === 'expired'
              ? 'border-red-400 bg-red-50/70'
              : 'border-slate-200 bg-white hover:border-red-200'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Expired Batches</p>
          <p className="mt-1 font-display text-2xl font-bold text-red-700">{summary.expired}</p>
        </button>

        <button
          type="button"
          onClick={() => setBucket('within_30')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            bucket === 'within_30'
              ? 'border-red-400 bg-red-50/60'
              : 'border-slate-200 bg-white hover:border-red-200'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Within 30 Days</p>
          <p className="mt-1 font-display text-2xl font-bold text-red-600">{summary.within30}</p>
        </button>

        <button
          type="button"
          onClick={() => setBucket('within_60')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            bucket === 'within_60'
              ? 'border-amber-400 bg-amber-50/70'
              : 'border-slate-200 bg-white hover:border-amber-200'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Within 60 Days</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-700">{summary.within60}</p>
        </button>

        <button
          type="button"
          onClick={() => setBucket('within_90')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            bucket === 'within_90'
              ? 'border-blue-400 bg-blue-50/70'
              : 'border-slate-200 bg-white hover:border-blue-200'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Within 90 Days</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0A1628]">{summary.within90}</p>
        </button>

        <button
          type="button"
          onClick={() => setBucket('safe')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            bucket === 'safe'
              ? 'border-[#0F766E] bg-[#ECFDF5]'
              : 'border-slate-200 bg-white hover:border-[#A7F3D0]'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Safe (&gt; 90 Days)</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0F766E]">{summary.safe}</p>
        </button>

        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-4 text-left">
          <p className="text-xs font-medium text-[#115E59]">Redistributable</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0F766E]">
            {summary.redistributableCount}
          </p>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {BUCKET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBucket(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                bucket === tab.id
                  ? 'bg-[#0A1628] text-white'
                  : 'bg-[#F8FAFC] text-slate-600 hover:bg-slate-100 hover:text-[#0A1628]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicine or batch..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      {statusNote && (
        <div className="flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#115E59]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
          <span>{statusNote}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Expiry Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {isLoading && items.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Analyzing batch expiry horizons...
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <CalendarClock className="h-10 w-10 text-slate-300" />
            <p className="mt-3 font-display text-sm font-semibold text-[#0A1628]">
              No batches in this expiry window
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Active inventory batches with positive stock appear here ordered by earliest expiry
              date (FEFO).
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Medicine</th>
                  <th className="px-4 py-3 font-semibold">Batch Number</th>
                  <th className="px-4 py-3 font-semibold">Available Qty</th>
                  <th className="px-4 py-3 font-semibold">Expiry Date</th>
                  <th className="px-4 py-3 font-semibold">Window</th>
                  <th className="px-4 py-3 font-semibold">FEFO &amp; Redistribution Guidance</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const badge = BUCKET_BADGE[item.bucket] || BUCKET_BADGE.safe;
                  return (
                    <tr key={item.batchId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#0A1628]">{item.medicineName}</p>
                        <p className="text-[11px] text-slate-500">
                          {[item.genericName, item.strength, item.dosageForm]
                            .filter(Boolean)
                            .join(' · ') || 'Catalogue SKU'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-medium text-[#0A1628]">
                        {item.batchNumber}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#0A1628]">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono text-xs text-[#0A1628]">{item.expiryDate}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.daysRemaining < 0
                            ? `${Math.abs(item.daysRemaining)} day(s) overdue`
                            : `${item.daysRemaining} day(s) left`}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          {item.isFefoRecommended && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                              <Sparkles className="h-3 w-3" />
                              FEFO First
                            </span>
                          )}
                          {item.redistributionEligible ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#0A1628]">
                              <ArrowLeftRight className="h-3 w-3" />
                              Redistribution Candidate
                            </span>
                          ) : item.bucket === 'expired' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                              <Ban className="h-3 w-3" />
                              Do Not Transfer
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] leading-snug text-slate-600">
                          {item.redistributionNote}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {item.bucket === 'expired' ? (
                          <button
                            type="button"
                            disabled={writingOffId === item.batchId}
                            onClick={() => handleWriteOff(item)}
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
                          >
                            {writingOffId === item.batchId ? 'Writing Off...' : 'Write Off'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
