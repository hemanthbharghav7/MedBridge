import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, Shield, Users } from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { fetchAdminUsers, toggleAdminUserStatus } from '../../services/adminService';
import type { AdminUserItem } from '../../types/admin';

export const AdminUsersPage: React.FC = () => {
  const { token, user: currentUser } = useFacilitySession();
  const [items, setItems] = useState<AdminUserItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchAdminUsers(token);
    setIsLoading(false);
    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }
    setItems(res.data.items || []);
  }, [token]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleToggle = async (u: AdminUserItem) => {
    if (!token) return;
    setBusyId(u.id);
    setError(null);
    setStatusMsg(null);
    const res = await toggleAdminUserStatus(token, u.id, !u.isActive);
    setBusyId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setStatusMsg(res.message);
    await loadUsers();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A1628]">Centres &amp; Users</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage facility manager and administrator account access.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadUsers()}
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

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-slate-500">Loading user accounts...</p>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Users className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2">No user accounts found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name &amp; Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Assigned Centre</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((u) => {
                  const isSelf = Number(currentUser?.id) === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0A1628]">{u.fullName}</p>
                        <p className="text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            u.role === 'admin'
                              ? 'bg-[#0A1628] text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {u.role === 'admin' && <Shield className="h-3 w-3" />}
                          {u.role.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {u.facilityName || 'Network Wide'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                            u.isActive
                              ? 'bg-[#ECFDF5] text-[#0F766E]'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => void handleToggle(u)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {u.isActive ? 'Pause' : 'Activate'}
                          </button>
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
