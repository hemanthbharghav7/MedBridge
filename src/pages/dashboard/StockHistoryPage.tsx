import React, { useCallback, useEffect, useState } from 'react';
import {
  History,
  Search,
  RefreshCw,
  AlertCircle,
  Eye,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  fetchStockHistory,
  fetchStockTransactionDetail,
} from '../../services/inventoryService';
import type { StockHistoryDetail, StockHistoryItem } from '../../types/inventory';

const TX_TYPE_LABELS: Record<string, { label: string; classes: string }> = {
  initial_stock: { label: 'Initial Stock', classes: 'bg-[#ECFDF5] text-[#0F766E]' },
  stock_in: { label: 'Stock In', classes: 'bg-[#ECFDF5] text-[#0F766E]' },
  dispensed: { label: 'Dispensed', classes: 'bg-blue-50 text-[#0A1628]' },
  internal_usage: { label: 'Internal Usage', classes: 'bg-blue-50 text-[#0A1628]' },
  consumption: { label: 'Consumption', classes: 'bg-blue-50 text-[#0A1628]' },
  damaged: { label: 'Damaged', classes: 'bg-amber-50 text-amber-800' },
  expired: { label: 'Expired', classes: 'bg-red-50 text-red-700' },
  expired_writeoff: { label: 'Expired Write-off', classes: 'bg-red-50 text-red-700' },
  adjustment: { label: 'Adjustment', classes: 'bg-slate-100 text-slate-700' },
  transfer_out: { label: 'Transfer Out', classes: 'bg-slate-100 text-[#0A1628]' },
  transfer_in: { label: 'Transfer In', classes: 'bg-[#ECFDF5] text-[#0F766E]' },
};

export const StockHistoryPage: React.FC = () => {
  const { token } = useFacilitySession();

  const [items, setItems] = useState<StockHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [filterMedicines, setFilterMedicines] = useState<
    Array<{ id: number; medicineName: string }>
  >([]);
  const [filterBatches, setFilterBatches] = useState<string[]>([]);

  const [medicineId, setMedicineId] = useState('');
  const [transactionType, setTransactionType] = useState('all');
  const [batchNumber, setBatchNumber] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDetail, setSelectedDetail] = useState<StockHistoryDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const res = await fetchStockHistory(token, {
      medicineId,
      transactionType,
      batchNumber,
      startDate,
      endDate,
      search,
      page,
      limit: 25,
    });
    setIsLoading(false);

    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }

    setItems(res.data.items);
    setTotal(res.data.total);
    setFilterMedicines(res.data.filters.medicines);
    setFilterBatches(res.data.filters.batches);
  }, [token, medicineId, transactionType, batchNumber, startDate, endDate, search, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadHistory();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadHistory]);

  const handleOpenDetail = async (transactionId: number) => {
    if (!token) return;
    setIsLoadingDetail(true);
    const res = await fetchStockTransactionDetail(token, transactionId);
    setIsLoadingDetail(false);
    if (res.ok && res.data) {
      setSelectedDetail(res.data.transaction);
    }
  };

  const clearFilters = () => {
    setMedicineId('');
    setTransactionType('all');
    setBatchNumber('');
    setStartDate('');
    setEndDate('');
    setSearch('');
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">Stock History</h1>
          <p className="mt-1 text-sm text-slate-600">
            Immutable audit trail of all stock additions, removals, adjustments, and transfers.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-semibold text-[#0F766E]">
          <ShieldCheck className="h-4 w-4" />
          Audit-Protected Ledger ({total} record{total === 1 ? '' : 's'})
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search medicine, batch, or remarks..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <select
            value={medicineId}
            onChange={(e) => {
              setMedicineId(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by medicine"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
          >
            <option value="">All Medicines</option>
            {filterMedicines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.medicineName}
              </option>
            ))}
          </select>

          <select
            value={transactionType}
            onChange={(e) => {
              setTransactionType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by transaction type"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
          >
            <option value="all">All Transaction Types</option>
            <option value="initial_stock">Initial Stock</option>
            <option value="stock_in">Stock In</option>
            <option value="dispensed">Dispensed</option>
            <option value="internal_usage">Internal Usage</option>
            <option value="damaged">Damaged</option>
            <option value="expired">Expired</option>
            <option value="adjustment">Adjustment</option>
            <option value="consumption">Consumption</option>
          </select>

          <select
            value={batchNumber}
            onChange={(e) => {
              setBatchNumber(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by batch"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
          >
            <option value="">All Batches</option>
            {filterBatches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearFilters}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={loadHistory}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-slate-700 hover:bg-slate-50"
              aria-label="Refresh stock history"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="font-medium">Date range:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            aria-label="Start date"
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-[#0A1628]"
          />
          <span>to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            aria-label="End date"
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-[#0A1628]"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Stock History Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {isLoading && items.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Loading transaction history...
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <History className="h-10 w-10 text-slate-300" />
            <p className="mt-3 font-display text-sm font-semibold text-[#0A1628]">
              No stock transactions found
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Transactions appear automatically whenever stock is added, removed, or adjusted in
              Medicine Inventory.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Transaction ID</th>
                  <th className="px-4 py-3 font-semibold">Medicine</th>
                  <th className="px-4 py-3 font-semibold">Batch Number</th>
                  <th className="px-4 py-3 font-semibold">Transaction Type</th>
                  <th className="px-4 py-3 font-semibold">Quantity</th>
                  <th className="px-4 py-3 font-semibold">Date and Time</th>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Remarks</th>
                  <th className="px-4 py-3 text-right font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((tx) => {
                  const badge = TX_TYPE_LABELS[tx.transactionType] || {
                    label: tx.transactionType,
                    classes: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0A1628]">
                        #TX-{tx.id}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#0A1628]">{tx.medicineName}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {tx.batchNumber || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3 font-semibold ${
                          tx.quantity >= 0 ? 'text-[#0F766E]' : 'text-red-600'
                        }`}
                      >
                        {tx.quantity >= 0 ? `+${tx.quantity}` : tx.quantity} {tx.unit}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {new Date(tx.transactionDate).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">{tx.performedByName}</td>
                      <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-500">
                        {tx.remarks || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(tx.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#0A1628] hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > 25 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-200 px-3 py-1 font-medium disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-200 px-3 py-1 font-medium disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detailed Transaction Modal */}
      {(selectedDetail || isLoadingDetail) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1628]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedDetail(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <p className="text-[11px] font-semibold text-[#0F766E] uppercase">
                  Immutable Transaction Audit
                </p>
                <h2 className="font-display text-lg font-semibold text-[#0A1628]">
                  {selectedDetail ? `#TX-${selectedDetail.id}` : 'Loading...'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isLoadingDetail && !selectedDetail ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading details...</div>
            ) : (
              selectedDetail && (
                <div className="space-y-4 px-6 py-5 text-xs">
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                    <div>
                      <span className="text-slate-400">Medicine</span>
                      <p className="font-semibold text-[#0A1628]">{selectedDetail.medicineName}</p>
                    </div>
                    <div>
                      <span className="text-slate-400">Batch Number</span>
                      <p className="font-mono font-semibold text-[#0A1628]">
                        {selectedDetail.batchNumber || '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Transaction Type</span>
                      <p className="font-semibold text-[#0A1628]">
                        {TX_TYPE_LABELS[selectedDetail.transactionType]?.label ||
                          selectedDetail.transactionType}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Quantity Change</span>
                      <p
                        className={`font-semibold ${
                          selectedDetail.quantity >= 0 ? 'text-[#0F766E]' : 'text-red-600'
                        }`}
                      >
                        {selectedDetail.quantity >= 0
                          ? `+${selectedDetail.quantity}`
                          : selectedDetail.quantity}{' '}
                        {selectedDetail.unit}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Balance After</span>
                      <p className="font-semibold text-[#0A1628]">
                        {selectedDetail.balanceAfter !== null
                          ? `${selectedDetail.balanceAfter} ${selectedDetail.unit}`
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Batch Expiry</span>
                      <p className="font-mono text-[#0A1628]">
                        {selectedDetail.expiryDate || '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Performed By</span>
                      <p className="font-medium text-[#0A1628]">
                        {selectedDetail.performedByName}
                        {selectedDetail.performedByEmail
                          ? ` (${selectedDetail.performedByEmail})`
                          : ''}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Timestamp</span>
                      <p className="text-[#0A1628]">
                        {new Date(selectedDetail.transactionDate).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div>
                    <span className="font-semibold text-slate-500">Remarks</span>
                    <p className="mt-1 rounded-lg border border-slate-200 bg-white p-3 text-[#0A1628]">
                      {selectedDetail.remarks || 'No remarks recorded.'}
                    </p>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
