import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Mail,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Search,
  UserCheck,
} from 'lucide-react';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  fetchAdminCentreDetail,
  fetchAdminCentres,
  toggleAdminCentreStatus,
} from '../../services/adminService';
import type { AdminCentreDetailResponse, AdminCentreSummary } from '../../types/admin';

const MARKER_COLOR: Record<AdminCentreSummary['healthStatus'], string> = {
  healthy: '#0F766E',
  warning: '#D97706',
  alert: '#DC2626',
  inactive: '#64748B',
};

export const AdminCentresMapPage: React.FC = () => {
  const { token } = useFacilitySession();
  const [searchParams, setSearchParams] = useSearchParams();

  const [centres, setCentres] = useState<AdminCentreSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const param = Number(searchParams.get('selected'));
    return Number.isInteger(param) && param > 0 ? param : null;
  });
  const [detail, setDetail] = useState<AdminCentreDetailResponse | null>(null);
  const [search, setSearch] = useState('');
  const [detailTab, setDetailTab] = useState<'stock' | 'shortages' | 'surplus' | 'transfers'>('stock');

  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadCentres = useCallback(async () => {
    if (!token) return;
    setIsLoadingList(true);
    setError(null);
    const res = await fetchAdminCentres(token);
    setIsLoadingList(false);
    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }
    const list = res.data.items || [];
    setCentres(list);
    setSelectedId((prev) => prev ?? (list[0]?.id ?? null));
  }, [token]);

  const loadDetail = useCallback(
    async (id: number) => {
      if (!token) return;
      setIsLoadingDetail(true);
      const res = await fetchAdminCentreDetail(token, id);
      setIsLoadingDetail(false);
      if (res.ok && res.data) {
        setDetail(res.data);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadCentres();
  }, [loadCentres]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  const handleSelectCentre = (id: number) => {
    setSelectedId(id);
    setSearchParams({ selected: String(id) });
  };

  const handleToggleCentreActive = async () => {
    if (!token || !detail) return;
    setTogglingStatus(true);
    setStatusMsg(null);
    setError(null);
    const nextActive = !detail.facility.isActive;
    const res = await toggleAdminCentreStatus(token, detail.facility.id, nextActive);
    setTogglingStatus(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setStatusMsg(res.message);
    await Promise.all([loadCentres(), loadDetail(detail.facility.id)]);
  };

  const filteredCentres = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return centres;
    return centres.filter(
      (c) =>
        c.facilityName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q) ||
        c.pinCode.includes(q),
    );
  }, [centres, search]);

  const mappableCentres = filteredCentres.filter(
    (c) => c.latitude !== null && c.longitude !== null,
  );

  const mapCenter: [number, number] = useMemo(() => {
    const selected = centres.find((c) => c.id === selectedId);
    if (selected && selected.latitude !== null && selected.longitude !== null) {
      return [selected.latitude, selected.longitude];
    }
    if (mappableCentres.length > 0) {
      return [mappableCentres[0].latitude!, mappableCentres[0].longitude!];
    }
    return [12.9716, 77.5946];
  }, [centres, selectedId, mappableCentres]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A1628]">Centres Map &amp; Live Stock</h1>
          <p className="mt-1 text-sm text-slate-500">
            Click any hospital, clinic, or health centre on the map to inspect its full details and live medicine stock.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadCentres()}
          disabled={isLoadingList}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isLoadingList ? 'animate-spin' : ''}`} />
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

      {/* Top Row: Map + Searchable Centre List */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Map */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 text-xs">
            <span className="font-semibold text-[#0A1628]">
              All Registered Centres ({mappableCentres.length} mapped)
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" /> Healthy
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" /> Near Expiry
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" /> Low Stock / Expired
              </span>
            </div>
          </div>

          <div className="h-[360px] w-full">
            <MapContainer
              center={mapCenter}
              zoom={11}
              scrollWheelZoom={true}
              className="h-full w-full z-10"
            >
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {mappableCentres.map((c) => (
                <CircleMarker
                  key={c.id}
                  center={[c.latitude!, c.longitude!]}
                  radius={selectedId === c.id ? 12 : 9}
                  pathOptions={{
                    color: selectedId === c.id ? '#0A1628' : MARKER_COLOR[c.healthStatus],
                    fillColor: MARKER_COLOR[c.healthStatus],
                    fillOpacity: 0.85,
                    weight: selectedId === c.id ? 3 : 2,
                  }}
                  eventHandlers={{
                    click: () => handleSelectCentre(c.id),
                  }}
                >
                  <Popup>
                    <div className="text-xs space-y-1">
                      <p className="font-bold text-[#0A1628]">{c.facilityName}</p>
                      <p className="text-slate-600">
                        {c.facilityType} · {c.city}, {c.state}
                      </p>
                      <p className="text-slate-700">
                        Stock: <strong>{c.usableUnits.toLocaleString()}</strong> units ({c.totalMedicines} medicines)
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSelectCentre(c.id)}
                        className="mt-1 rounded bg-[#0F766E] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        View Full Details &amp; Stock
                      </button>
                    </div>
                  </Popup>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
        </div>

        {/* Searchable List */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search centre by name, city, PIN..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[340px] flex-1 divide-y divide-slate-100 overflow-y-auto">
            {filteredCentres.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">No matching centres found.</p>
            ) : (
              filteredCentres.map((c) => {
                const isSelected = selectedId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCentre(c.id)}
                    className={`w-full px-4 py-3 text-left transition ${
                      isSelected ? 'bg-[#ECFDF5]/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#0A1628]">{c.facilityName}</p>
                        <p className="text-[11px] text-slate-500">
                          {c.facilityType} · {c.city}, {c.state} ({c.pinCode})
                        </p>
                      </div>
                      <span
                        className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: MARKER_COLOR[c.healthStatus] }}
                      />
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-slate-600">
                      <span>{c.usableUnits.toLocaleString()} units</span>
                      <span>· {c.totalMedicines} meds</span>
                      {c.expiredBatches > 0 && (
                        <span className="font-semibold text-rose-700">· {c.expiredBatches} expired</span>
                      )}
                      {c.lowStockBatches > 0 && (
                        <span className="font-semibold text-amber-700">· {c.lowStockBatches} low</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Unified Selected Centre Details & Full Live Stock Section */}
      {selectedId && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          {isLoadingDetail || !detail ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Loading centre details and live stock...
            </p>
          ) : (
            <>
              {/* Centre Profile Header */}
              <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Building2 className="h-5 w-5 text-[#0F766E]" />
                    <h2 className="text-xl font-bold text-[#0A1628]">
                      {detail.facility.facilityName}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {detail.facility.facilityType}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        detail.facility.isActive
                          ? 'bg-[#ECFDF5] text-[#0F766E]'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {detail.facility.isActive ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {[detail.facility.addressLine, detail.facility.city, detail.facility.state, detail.facility.pinCode]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                    {detail.facility.contactPhone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {detail.facility.contactPhone}
                      </span>
                    )}
                    {detail.facility.contactEmail && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        {detail.facility.contactEmail}
                      </span>
                    )}
                  </div>

                  {detail.managers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-600">
                      <UserCheck className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>
                        Manager:{' '}
                        <strong className="text-[#0A1628]">
                          {detail.managers.map((m) => `${m.fullName} (${m.email})`).join(', ')}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={togglingStatus}
                  onClick={() => void handleToggleCentreActive()}
                  className={`self-start rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    detail.facility.isActive
                      ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                  }`}
                >
                  {togglingStatus
                    ? 'Updating...'
                    : detail.facility.isActive
                      ? 'Pause Centre'
                      : 'Activate Centre'}
                </button>
              </div>

              {/* Detail Tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['stock', `Live Stock (${detail.batches.length})`],
                    ['shortages', `Shortage Needs (${detail.shortages.length})`],
                    ['surplus', `Posted Surplus (${detail.surplus.length})`],
                    ['transfers', `Recent Transfers (${detail.transfers.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDetailTab(key)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      detailTab === key
                        ? 'bg-[#0A1628] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              {detailTab === 'stock' && (
                detail.batches.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    <Package className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2">No active medicine stock recorded at this centre.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-3.5 py-2.5">Medicine</th>
                          <th className="px-3.5 py-2.5">Batch</th>
                          <th className="px-3.5 py-2.5">Quantity</th>
                          <th className="px-3.5 py-2.5">Min Level</th>
                          <th className="px-3.5 py-2.5">Expiry Date</th>
                          <th className="px-3.5 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.batches.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5">
                              <p className="font-semibold text-[#0A1628]">{b.medicineName}</p>
                              {b.medicineCode && (
                                <p className="font-mono text-[10px] text-[#0F766E]">{b.medicineCode}</p>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-slate-700">{b.batchNumber}</td>
                            <td className="px-3.5 py-2.5 font-semibold text-[#0A1628]">
                              {b.quantity} {b.unit}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-600">{b.minThreshold}</td>
                            <td className="px-3.5 py-2.5">
                              <span className="font-mono text-slate-700">{b.expiryDate}</span>
                              <span className="ml-1.5 text-[11px] text-slate-500">
                                ({b.daysRemaining < 0 ? 'Expired' : `${b.daysRemaining}d`})
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                  b.daysRemaining < 0 || b.status === 'expired'
                                    ? 'bg-rose-100 text-rose-800'
                                    : b.status === 'critical' || b.status === 'low_stock'
                                      ? 'bg-amber-100 text-amber-800'
                                      : b.status === 'near_expiry'
                                        ? 'bg-orange-100 text-orange-800'
                                        : 'bg-[#ECFDF5] text-[#0F766E]'
                                }`}
                              >
                                {b.daysRemaining < 0 ? 'expired' : b.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {detailTab === 'shortages' && (
                detail.shortages.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No shortage requests posted.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.shortages.map((s) => (
                      <div key={s.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-[#0A1628]">
                            {s.medicineName} — {s.quantityNeeded} {s.unit}
                          </p>
                          {s.notes && <p className="text-slate-500">{s.notes}</p>}
                        </div>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold uppercase text-amber-800">
                          {s.urgency} · {s.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              )}

              {detailTab === 'surplus' && (
                detail.surplus.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No surplus stock posted.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.surplus.map((sl) => (
                      <div key={sl.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-[#0A1628]">
                            {sl.medicineName} — {sl.quantityAvailable} {sl.unit} (Batch {sl.batchNumber})
                          </p>
                          <p className="text-slate-500">Expires {sl.expiryDate}</p>
                        </div>
                        <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-semibold uppercase text-[#0F766E]">
                          {sl.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              )}

              {detailTab === 'transfers' && (
                detail.transfers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">No transfers recorded for this centre.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.transfers.map((t) => (
                      <div key={t.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-[#0A1628]">
                            #{t.id} · {t.medicineName} ({t.quantity})
                          </p>
                          <p className="text-slate-500">
                            {t.fromFacilityName} → {t.toFacilityName}
                          </p>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold capitalize text-slate-700 border border-slate-200">
                          {t.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
