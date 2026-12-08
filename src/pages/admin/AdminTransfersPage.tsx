import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeftRight, RefreshCw } from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { fetchAdminTransfers } from '../../services/adminService';
import type { AdminTransfersResponse } from '../../types/admin';

export const AdminTransfersPage: React.FC = () => {
  const { token } = useFacilitySession();
  const [data, setData] = useState<AdminTransfersResponse | null>(null);
  const [tab, setTab] = useState<'transfers' | 'shortages' | 'surplus'>('transfers');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchAdminTransfers(token);
    setIsLoading(false);
    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }
    setData(res.data);
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A1628]">Transfers, Shortages &amp; Surplus</h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor medicine transfers, open shortage needs, and shared surplus across the whole network.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['transfers', `Transfers (${data?.transfers.length ?? 0})`],
            ['shortages', `Shortage Needs (${data?.shortages.length ?? 0})`],
            ['surplus', `Posted Surplus (${data?.surplus.length ?? 0})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === key
                ? 'bg-[#0A1628] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading network activity...</p>
        ) : tab === 'transfers' ? (
          !data || data.transfers.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              <ArrowLeftRight className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2">No transfers found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Request</th>
                    <th className="px-4 py-3">Medicine</th>
                    <th className="px-4 py-3">From → To</th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.transfers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-700">#{t.id}</td>
                      <td className="px-4 py-3 font-semibold text-[#0A1628]">{t.medicineName}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {t.fromFacilityName} → {t.toFacilityName}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#0F766E]">
                        {t.quantityApproved ?? t.quantityRequested}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-slate-700">
                          {t.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'shortages' ? (
          !data || data.shortages.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">No shortage requests posted.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.shortages.map((s) => (
                <div key={s.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                  <div>
                    <p className="font-semibold text-[#0A1628]">
                      {s.medicineName} ({s.quantityNeeded} {s.unit})
                    </p>
                    <p className="text-slate-500">
                      {s.facilityName} · {s.city} {s.notes ? `— ${s.notes}` : ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold uppercase text-amber-800">
                    {s.urgency} · {s.status}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : !data || data.surplus.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No surplus listings posted.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.surplus.map((sl) => (
              <div key={sl.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                <div>
                  <p className="font-semibold text-[#0A1628]">
                    {sl.medicineName} ({sl.quantityAvailable} {sl.unit})
                  </p>
                  <p className="text-slate-500">
                    {sl.facilityName} · {sl.city} · Batch {sl.batchNumber} · Exp {sl.expiryDate}
                  </p>
                </div>
                <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-semibold uppercase text-[#0F766E]">
                  {sl.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
