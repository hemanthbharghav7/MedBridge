import React, { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  Search,
  RefreshCw,
  AlertCircle,
  Building2,
  X,
  Eye,
} from 'lucide-react';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { fetchFacilityNetwork } from '../../services/networkRedistributionService';
import type { CurrentNetworkFacility, NetworkFacility } from '../../types/networkRedistribution';

export const FacilityNetworkPage: React.FC = () => {
  const { token } = useFacilitySession();

  const [currentFacility, setCurrentFacility] = useState<CurrentNetworkFacility | null>(null);
  const [facilities, setFacilities] = useState<NetworkFacility[]>([]);
  const [selectedFacility, setSelectedFacility] = useState<NetworkFacility | null>(null);

  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [medicineFilter, setMedicineFilter] = useState('');
  const [indicator, setIndicator] = useState('all');
  const [maxDistanceKm, setMaxDistanceKm] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNetwork = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const res = await fetchFacilityNetwork(token, {
      search,
      city: cityFilter,
      medicine: medicineFilter,
      indicator,
      maxDistanceKm,
    });
    setIsLoading(false);

    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }

    setCurrentFacility(res.data.currentFacility);
    setFacilities(res.data.facilities);
  }, [token, search, cityFilter, medicineFilter, indicator, maxDistanceKm]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadNetwork();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadNetwork]);

  const mapCenter: [number, number] =
    currentFacility?.latitude != null && currentFacility?.longitude != null
      ? [currentFacility.latitude, currentFacility.longitude]
      : [20.5937, 78.9629]; // India center fallback

  const mapZoom = currentFacility?.latitude != null ? 10 : 5;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">
            Facility Network
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Discover registered healthcare facilities, distances, shortage/surplus indicators, and
            medicines available for transfer.
          </p>
        </div>

        <button
          type="button"
          onClick={loadNetwork}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A1628] hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Network
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search facility or PIN..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs text-[#0A1628]"
          />
        </div>

        <input
          type="text"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          placeholder="Filter by city..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A1628]"
        />

        <input
          type="text"
          value={medicineFilter}
          onChange={(e) => setMedicineFilter(e.target.value)}
          placeholder="Medicine name or MB-MED code..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0A1628]"
        />

        <select
          value={indicator}
          onChange={(e) => setIndicator(e.target.value)}
          aria-label="Filter by indicator"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A1628]"
        >
          <option value="all">All Indicators</option>
          <option value="surplus">Has Transferable Surplus</option>
          <option value="shortage">Has Shortage Needs</option>
        </select>

        <select
          value={maxDistanceKm}
          onChange={(e) => setMaxDistanceKm(e.target.value)}
          aria-label="Filter by distance"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A1628]"
        >
          <option value="">Any Distance</option>
          <option value="10">Within 10 km</option>
          <option value="25">Within 25 km</option>
          <option value="50">Within 50 km</option>
          <option value="100">Within 100 km</option>
        </select>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* OpenStreetMap + Leaflet Interactive Map */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-xs">
          <span className="font-display font-semibold text-[#0A1628]">
            Connected Facilities Map (OpenStreetMap)
          </span>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0A1628]" />
              Your Facility
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
              Surplus Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
              Shortage Reported
            </span>
          </div>
        </div>

        <div className="h-80 w-full">
          <MapContainer
            key={`${mapCenter[0]}-${mapCenter[1]}`}
            center={mapCenter}
            zoom={mapZoom}
            scrollWheelZoom={false}
            className="h-full w-full z-10"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {currentFacility?.latitude != null && currentFacility?.longitude != null && (
              <CircleMarker
                center={[currentFacility.latitude, currentFacility.longitude]}
                radius={10}
                pathOptions={{ color: '#0A1628', fillColor: '#0A1628', fillOpacity: 0.9 }}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-bold">{currentFacility.facilityName} (You)</p>
                    <p>
                      {currentFacility.city}, {currentFacility.state}
                    </p>
                  </div>
                </Popup>
              </CircleMarker>
            )}

            {facilities
              .filter((f) => f.latitude != null && f.longitude != null)
              .map((f) => {
                const color = f.hasShortage
                  ? '#DC2626'
                  : f.hasSurplus
                    ? '#0F766E'
                    : '#64748B';
                return (
                  <CircleMarker
                    key={f.id}
                    center={[f.latitude as number, f.longitude as number]}
                    radius={8}
                    pathOptions={{ color, fillColor: color, fillOpacity: 0.85 }}
                  >
                    <Popup>
                      <div className="text-xs space-y-1">
                        <p className="font-bold text-[#0A1628]">{f.facilityName}</p>
                        <p className="text-slate-600">
                          {f.facilityType} · {f.city}, {f.state}
                        </p>
                        {f.distanceKm !== null && (
                          <p className="font-medium text-[#0F766E]">{f.distanceKm} km away</p>
                        )}
                        <p>
                          Surplus SKUs: {f.surplusCount} · Shortages: {f.shortageCount}
                        </p>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
          </MapContainer>
        </div>
      </div>

      {/* Directory Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {facilities.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <Building2 className="h-10 w-10 text-slate-300" />
            <p className="mt-3 font-display text-sm font-semibold text-[#0A1628]">
              No other facilities match your filters
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Other registered hospitals, clinics, and primary healthcare centres appear here once
              they sign up on MEDBRIDGE.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Facility Name</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Location</th>
                  <th className="px-4 py-3 font-semibold">Distance</th>
                  <th className="px-4 py-3 font-semibold">Indicators</th>
                  <th className="px-4 py-3 font-semibold">Transferable Medicines</th>
                  <th className="px-4 py-3 text-right font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {facilities.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-semibold text-[#0A1628]">
                      {f.facilityName}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{f.facilityType}</td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#0F766E]" />
                        {f.city}, {f.state} ({f.pinCode})
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#0A1628]">
                      {f.distanceKm !== null ? `${f.distanceKm} km` : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {f.hasSurplus && (
                          <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                            {f.surplusCount} Surplus
                          </span>
                        )}
                        {f.hasShortage && (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                            {f.shortageCount} Shortage
                          </span>
                        )}
                        {!f.hasSurplus && !f.hasShortage && (
                          <span className="text-[11px] text-slate-400">Balanced</span>
                        )}
                      </div>
                    </td>
                    <td className="max-w-xs truncate px-4 py-3.5 text-xs text-slate-600">
                      {f.availableMedicines.length > 0
                        ? f.availableMedicines
                            .slice(0, 3)
                            .map((m) => `${m.medicineName} (${m.transferableQuantity})`)
                            .join(', ')
                        : 'None listed'}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedFacility(f)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#0A1628] hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Facility Operational Detail Modal */}
      {selectedFacility && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1628]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedFacility(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <p className="text-[11px] font-semibold text-[#0F766E] uppercase">
                  {selectedFacility.facilityType}
                </p>
                <h2 className="font-display text-lg font-semibold text-[#0A1628]">
                  {selectedFacility.facilityName}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedFacility.city}, {selectedFacility.state} · {selectedFacility.pinCode}
                  {selectedFacility.distanceKm !== null
                    ? ` · ${selectedFacility.distanceKm} km away`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFacility(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 px-6 py-5 text-xs">
              <div>
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Medicines Available for Potential Transfer ({selectedFacility.availableMedicines.length})
                </h3>
                {selectedFacility.availableMedicines.length === 0 ? (
                  <p className="mt-2 text-slate-500">No transferable surplus listed.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {selectedFacility.availableMedicines.map((m) => (
                      <li
                        key={m.medicineId}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5"
                      >
                        <div>
                          <p className="font-semibold text-[#0A1628]">{m.medicineName}</p>
                          <p className="font-mono text-[10px] text-[#0F766E]">
                            {m.medicineCode}
                            {m.nearestExpiryDate ? ` · Exp: ${m.nearestExpiryDate}` : ''}
                          </p>
                        </div>
                        <span className="font-semibold text-[#0F766E]">
                          {m.transferableQuantity} {m.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="font-display text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Open Shortage Needs ({selectedFacility.openShortageNeeds.length})
                </h3>
                {selectedFacility.openShortageNeeds.length === 0 ? (
                  <p className="mt-2 text-slate-500">No open shortage requests.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {selectedFacility.openShortageNeeds.map((n, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50/50 px-3.5 py-2.5"
                      >
                        <div>
                          <p className="font-semibold text-[#0A1628]">{n.medicineName}</p>
                          {n.medicineCode && (
                            <span className="font-mono text-[10px] text-red-700">
                              {n.medicineCode}
                            </span>
                          )}
                        </div>
                        <span className="font-semibold text-red-700">
                          Needs {n.quantityNeeded} {n.unit} ({n.urgency})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
