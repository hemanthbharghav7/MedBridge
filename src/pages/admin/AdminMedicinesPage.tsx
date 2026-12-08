import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Pill, RefreshCw, XCircle } from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { decideAdminMedicineRequest, fetchAdminMedicines } from '../../services/adminService';
import type { AdminMedicinesResponse } from '../../types/admin';

export const AdminMedicinesPage: React.FC = () => {
  const { token } = useFacilitySession();
  const [data, setData] = useState<AdminMedicinesResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchAdminMedicines(token);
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

  const handleDecision = async (id: number, decision: 'approved' | 'rejected') => {
    if (!token) return;
    setBusyId(id);
    setError(null);
    setStatusMsg(null);
    const res = await decideAdminMedicineRequest(token, id, decision);
    setBusyId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setStatusMsg(res.message);
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A1628]">Medicines &amp; Requests</h1>
          <p className="mt-1 text-sm text-slate-500">
            Review new medicine requests from centres and view shared medicine stock across the network.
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

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm text-[#0F766E]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Pending / Recent Medicine Requests */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-[#0A1628]">New Medicine Requests</h2>
        {!data || data.requests.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No medicine requests submitted yet.</p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {data.requests.map((r) => (
              <div
                key={r.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#0A1628]">{r.medicineName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        r.status === 'approved'
                          ? 'bg-[#ECFDF5] text-[#0F766E]'
                          : r.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Requested by <strong>{r.facilityName}</strong> ({r.requestedByName})
                    {r.reason ? ` — ${r.reason}` : ''}
                  </p>
                </div>

                {r.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleDecision(r.id, 'approved')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve &amp; Add
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleDecision(r.id, 'rejected')}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Shared Medicines List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-[#0A1628]">Shared Medicine List</h2>
        </div>

        {isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading medicines...</p>
        ) : !data || data.medicines.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Pill className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2">No medicines recorded yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Medicine Name</th>
                  <th className="px-4 py-3">Centres Holding</th>
                  <th className="px-4 py-3">Total Network Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.medicines.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-[#0F766E]">{m.medicineCode}</td>
                    <td className="px-4 py-3 font-semibold text-[#0A1628]">{m.medicineName}</td>
                    <td className="px-4 py-3 text-slate-600">{m.centresHolding}</td>
                    <td className="px-4 py-3 font-semibold text-[#0A1628]">
                      {m.networkStock.toLocaleString()} {m.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
