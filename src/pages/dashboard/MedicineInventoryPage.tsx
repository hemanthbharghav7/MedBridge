import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Minus,
  Search,
  ArrowUpDown,
  Eye,
  ClipboardPlus,
  RefreshCw,
  AlertCircle,
  Package,
  Megaphone,
  Download,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import { fetchInventoryList } from '../../services/inventoryService';
import type { InventoryMedicineRow, InventorySummary } from '../../types/inventory';
import { AddStockModal } from '../../components/inventory/AddStockModal';
import { RemoveStockModal } from '../../components/inventory/RemoveStockModal';
import { RequestMedicineModal } from '../../components/inventory/RequestMedicineModal';
import { PostShortageModal } from '../../components/inventory/PostShortageModal';
import { MedicineDetailDrawer } from '../../components/inventory/MedicineDetailDrawer';

const STATUS_BADGE: Record<string, { label: string; classes: string }> = {
  in_stock: {
    label: 'In Stock',
    classes: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
  },
  low_stock: {
    label: 'Low Stock',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  critical: {
    label: 'Critical',
    classes: 'bg-red-50 text-red-700 border-red-200',
  },
  near_expiry: {
    label: 'Near Expiry',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  expired: {
    label: 'Expired',
    classes: 'bg-red-50 text-red-700 border-red-200',
  },
  out_of_stock: {
    label: 'Out of Stock',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const MedicineInventoryPage: React.FC = () => {
  const { token } = useFacilitySession();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'name' | 'quantity' | 'expiry'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [items, setItems] = useState<InventoryMedicineRow[]>([]);
  const [summary, setSummary] = useState<InventorySummary>({
    totalMedicines: 0,
    inStockCount: 0,
    lowStockCount: 0,
    nearExpiryCount: 0,
    outOfStockOrExpiredCount: 0,
    totalAvailableUnits: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals & Detail Drawer
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addInitialMed, setAddInitialMed] = useState<{
    medicineId?: number;
    medicineName: string;
    unit?: string;
    minimumStockLevel?: number;
  } | null>(null);

  const [removeModalOpen, setRemoveModalOpen] = useState(false);
  const [removeInitialMedId, setRemoveInitialMedId] = useState<number | null>(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [postShortageOpen, setPostShortageOpen] = useState(false);
  const [detailMedicineId, setDetailMedicineId] = useState<number | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null && q !== search) {
      setSearch(q);
    }
  }, [searchParams]);

  const loadInventory = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const res = await fetchInventoryList(token, {
      search: search.trim(),
      status: statusFilter,
      sortBy,
      sortDir,
    });
    setIsLoading(false);

    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }

    setItems(res.data.items);
    setSummary(res.data.summary);
  }, [token, search, statusFilter, sortBy, sortDir]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadInventory();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadInventory]);

  const toggleSort = (field: 'name' | 'quantity' | 'expiry') => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Action Buttons */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">
            Medicine Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, and manage your facility&apos;s batch-level medicine stock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => {
              const escapeCsv = (val: string) =>
                val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
              const lines = [
                'medicine_code,medicine_name,usable_quantity,unit,nearest_expiry,status',
                ...items.map((row) =>
                  [
                    escapeCsv(row.medicineCode || ''),
                    escapeCsv(row.medicineName),
                    row.totalAvailableQuantity,
                    escapeCsv(row.unit || 'units'),
                    row.nearestExpiryDate || '',
                    row.stockStatus,
                  ].join(','),
                ),
              ].join('\n');
              const blob = new Blob([lines], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `medbridge_inventory_${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A1628] transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-[#0F766E]" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => setPostShortageOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
          >
            <Megaphone className="h-4 w-4 text-amber-700" />
            Post Shortage Need
          </button>

          <button
            type="button"
            onClick={() => setRequestModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A1628] transition-colors hover:bg-slate-50"
          >
            <ClipboardPlus className="h-4 w-4 text-[#0F766E]" />
            Request Medicine
          </button>

          <button
            type="button"
            onClick={() => {
              setRemoveInitialMedId(null);
              setRemoveModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#0A1628] bg-[#0A1628] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#13233E]"
          >
            <Minus className="h-4 w-4" />
            Remove Stock
          </button>

          <button
            type="button"
            onClick={() => {
              setAddInitialMed(null);
              setAddModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#115E59]"
          >
            <Plus className="h-4 w-4" />
            Add Stock
          </button>
        </div>
      </div>

      {/* Live Summary Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Medicines</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0A1628]">
            {summary.totalMedicines}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Usable Units</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0F766E]">
            {summary.totalAvailableUnits.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Low / Critical</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-700">
            {summary.lowStockCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Near Expiry</p>
          <p className="mt-1 font-display text-2xl font-bold text-red-700">
            {summary.nearExpiryCount}
          </p>
        </div>
      </div>

      {/* Search, Status Filter, Sort Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              const val = e.target.value;
              setSearch(val);
              if (val) {
                setSearchParams({ q: val });
              } else {
                setSearchParams({});
              }
            }}
            placeholder="Search by medicine name, generic, strength, or dosage form..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0A1628] placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by stock status"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="critical">Critical</option>
            <option value="near_expiry">Near Expiry</option>
            <option value="expired">Expired</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>

          <button
            type="button"
            onClick={() => toggleSort('quantity')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              sortBy === 'quantity'
                ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E]'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Qty {sortBy === 'quantity' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </button>

          <button
            type="button"
            onClick={() => toggleSort('expiry')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              sortBy === 'expiry'
                ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E]'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Expiry {sortBy === 'expiry' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </button>

          <button
            type="button"
            onClick={loadInventory}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            aria-label="Refresh inventory"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Inventory Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {isLoading && items.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Loading facility inventory...
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <Package className="h-10 w-10 text-slate-300" />
            <p className="mt-3 font-display text-sm font-semibold text-[#0A1628]">
              No medicines match your current view
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Add your first medicine batch or adjust your search and status filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setAddInitialMed(null);
                setAddModalOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              <Plus className="h-4 w-4" />
              Add First Medicine Batch
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Medicine Name</th>
                  <th className="px-4 py-3 font-semibold">Generic Name</th>
                  <th className="px-4 py-3 font-semibold">Strength</th>
                  <th className="px-4 py-3 font-semibold">Dosage Form</th>
                  <th className="px-4 py-3 font-semibold">Total Available Qty</th>
                  <th className="px-4 py-3 font-semibold">Unit</th>
                  <th className="px-4 py-3 font-semibold">Batches</th>
                  <th className="px-4 py-3 font-semibold">Min Level</th>
                  <th className="px-4 py-3 font-semibold">Stock Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => {
                  const badge = STATUS_BADGE[row.stockStatus] || STATUS_BADGE.in_stock;
                  return (
                    <tr key={row.medicineId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-semibold text-[#0A1628]">
                        <button
                          type="button"
                          onClick={() => setDetailMedicineId(row.medicineId)}
                          className="text-left hover:text-[#0F766E] hover:underline"
                        >
                          {row.medicineName}
                        </button>
                        {row.medicineCode && (
                          <span className="mt-0.5 block font-mono text-[10px] font-medium text-[#0F766E]">
                            {row.medicineCode}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{row.genericName || '—'}</td>
                      <td className="px-4 py-3.5 text-slate-600">{row.strength || '—'}</td>
                      <td className="px-4 py-3.5 text-slate-600">{row.dosageForm || '—'}</td>
                      <td className="px-4 py-3.5 font-semibold text-[#0A1628]">
                        {row.totalAvailableQuantity.toLocaleString()}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{row.unit}</td>
                      <td className="px-4 py-3.5 text-slate-700">{row.numberOfBatches}</td>
                      <td className="px-4 py-3.5 text-slate-600">{row.minimumStockLevel}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailMedicineId(row.medicineId)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-[#0A1628] hover:bg-slate-100"
                            title="View medicine & batch details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAddInitialMed({
                                medicineId: row.medicineId,
                                medicineName: row.medicineName,
                                unit: row.unit,
                                minimumStockLevel: row.minimumStockLevel,
                              });
                              setAddModalOpen(true);
                            }}
                            className="rounded-md bg-[#ECFDF5] p-1.5 text-[#0F766E] hover:bg-[#D1FAE5]"
                            title="Add batch"
                            aria-label={`Add stock for ${row.medicineName}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRemoveInitialMedId(row.medicineId);
                              setRemoveModalOpen(true);
                            }}
                            className="rounded-md bg-slate-100 p-1.5 text-[#0A1628] hover:bg-slate-200"
                            title="Remove stock (FEFO)"
                            aria-label={`Remove stock for ${row.medicineName}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals & Detail Drawer */}
      {token && (
        <>
          <AddStockModal
            isOpen={addModalOpen}
            token={token}
            initialMedicine={addInitialMed}
            onClose={() => setAddModalOpen(false)}
            onSuccess={loadInventory}
            onOpenRequestMedicine={() => setRequestModalOpen(true)}
          />

          <RemoveStockModal
            isOpen={removeModalOpen}
            token={token}
            medicines={items}
            initialMedicineId={removeInitialMedId}
            onClose={() => setRemoveModalOpen(false)}
            onSuccess={loadInventory}
          />

          <RequestMedicineModal
            isOpen={requestModalOpen}
            token={token}
            onClose={() => setRequestModalOpen(false)}
          />

          <PostShortageModal
            isOpen={postShortageOpen}
            token={token}
            onClose={() => setPostShortageOpen(false)}
            onSuccess={loadInventory}
          />

          <MedicineDetailDrawer
            medicineId={detailMedicineId}
            token={token}
            onClose={() => setDetailMedicineId(null)}
            onInventoryUpdated={loadInventory}
            onQuickAddBatch={(med) => {
              setDetailMedicineId(null);
              setAddInitialMed(med);
              setAddModalOpen(true);
            }}
            onQuickRemoveStock={(medId) => {
              setDetailMedicineId(null);
              setRemoveInitialMedId(medId);
              setRemoveModalOpen(true);
            }}
          />
        </>
      )}
    </div>
  );
};
