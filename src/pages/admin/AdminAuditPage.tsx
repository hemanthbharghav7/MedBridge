import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, RefreshCw, Search } from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { fetchAdminAuditLogs } from '../../services/adminService';
import type { AdminAuditItem } from '../../types/admin';

export const AdminAuditPage: React.FC = () => {
  const { token } = useFacilitySession();
  const [items, setItems] = useState<AdminAuditItem[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchAdminAuditLogs(token, search);
    setIsLoading(false);
    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }
    setItems(res.data.items || []);
  }, [token, search]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A1628]">Activity Logs</h1>
          <p className="mt-1 text-sm text-slate-500">
            Recent actions recorded across all centres and users.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by action, centre, or user..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading activity logs...</p>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Activity className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2">No matching activity logs found.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-2 px-5 py-3 text-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0A1628]">
                      {log.action.replace(/_/g, ' ')}
                    </span>
                    <span className="font-semibold text-[#0F766E]">{log.facilityName}</span>
                    <span className="text-slate-500">by {log.actorName}</span>
                  </div>
                </div>
                <span className="text-slate-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
