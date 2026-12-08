import React, { useEffect, useState } from 'react';
import {
  X,
  Edit3,
  Trash2,
  Sparkles,
  Loader2,
  AlertCircle,
  Check,
  Plus,
  Minus,
} from 'lucide-react';
import {
  deleteBatchRecord,
  fetchMedicineDetail,
  updateBatchRecord,
  updateMedicineMetadata,
} from '../../services/inventoryService';
import type { MedicineBatchDetail, MedicineDetailResponse } from '../../types/inventory';

interface MedicineDetailDrawerProps {
  medicineId: number | null;
  token: string;
  onClose: () => void;
  onInventoryUpdated: () => void;
  onQuickAddBatch: (medicine: {
    medicineId: number;
    medicineName: string;
    unit: string;
    minimumStockLevel: number;
  }) => void;
  onQuickRemoveStock: (medicineId: number) => void;
}

const BATCH_STATUS_BADGE: Record<string, string> = {
  active: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
  low_stock: 'bg-amber-50 text-amber-800 border-amber-200',
  critical: 'bg-red-50 text-red-700 border-red-200',
  near_expiry: 'bg-amber-50 text-amber-800 border-amber-200',
  expired: 'bg-red-50 text-red-700 border-red-200',
  depleted: 'bg-slate-100 text-slate-500 border-slate-200',
};

export const MedicineDetailDrawer: React.FC<MedicineDetailDrawerProps> = ({
  medicineId,
  token,
  onClose,
  onInventoryUpdated,
  onQuickAddBatch,
  onQuickRemoveStock,
}) => {
  const [detail, setDetail] = useState<MedicineDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Edit medicine metadata
  const [editingMeta, setEditingMeta] = useState(false);
  const [genericName, setGenericName] = useState('');
  const [strength, setStrength] = useState('');
  const [dosageForm, setDosageForm] = useState('');
  const [unit, setUnit] = useState('units');
  const [minThreshold, setMinThreshold] = useState('20');
  const [savingMeta, setSavingMeta] = useState(false);

  // Edit batch inline
  const [editingBatchId, setEditingBatchId] = useState<number | null>(null);
  const [batchNumber, setBatchNumber] = useState('');
  const [batchQty, setBatchQty] = useState('');
  const [batchExpiry, setBatchExpiry] = useState('');
  const [batchSupplier, setBatchSupplier] = useState('');
  const [savingBatch, setSavingBatch] = useState(false);
  const [deletingBatchId, setDeletingBatchId] = useState<number | null>(null);

  const loadDetail = async () => {
    if (!medicineId) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchMedicineDetail(token, medicineId);
    setIsLoading(false);

    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }

    setDetail(res.data);
    setGenericName(res.data.medicine.genericName || '');
    setStrength(res.data.medicine.strength || '');
    setDosageForm(res.data.medicine.dosageForm || '');
    setUnit(res.data.medicine.unit || 'units');
    setMinThreshold(String(res.data.medicine.defaultMinThreshold));
  };

  useEffect(() => {
    if (medicineId) {
      setEditingMeta(false);
      setEditingBatchId(null);
      loadDetail();
    } else {
      setDetail(null);
    }
  }, [medicineId, token]);

  if (!medicineId) return null;

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setError(null);
    const minNum = Number(minThreshold);
    if (!Number.isInteger(minNum) || minNum < 0) {
      setError('Minimum stock level must be a non-negative integer.');
      return;
    }

    setSavingMeta(true);
    const res = await updateMedicineMetadata(token, detail.medicine.id, {
      genericName: genericName.trim() || undefined,
      strength: strength.trim() || undefined,
      dosageForm: dosageForm.trim() || undefined,
      unit: unit.trim() || 'units',
      minThreshold: minNum,
    });
    setSavingMeta(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setEditingMeta(false);
    await loadDetail();
    onInventoryUpdated();
  };

  const startEditBatch = (batch: MedicineBatchDetail) => {
    setEditingBatchId(batch.id);
    setBatchNumber(batch.batchNumber);
    setBatchQty(String(batch.quantity));
    setBatchExpiry(batch.expiryDate);
    setBatchSupplier(batch.supplierName || '');
    setError(null);
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBatchId) return;
    const qtyNum = Number(batchQty);
    if (!batchNumber.trim() || !Number.isInteger(qtyNum) || qtyNum < 0 || !batchExpiry) {
      setError('Provide a valid batch number, non-negative quantity, and expiry date.');
      return;
    }

    setSavingBatch(true);
    const res = await updateBatchRecord(token, editingBatchId, {
      batchNumber: batchNumber.trim(),
      quantity: qtyNum,
      expiryDate: batchExpiry,
      supplierName: batchSupplier.trim() || null,
    });
    setSavingBatch(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setEditingBatchId(null);
    await loadDetail();
    onInventoryUpdated();
  };

  const handleDeleteBatch = async (batch: MedicineBatchDetail) => {
    setError(null);
    setDeletingBatchId(batch.id);
    const res = await deleteBatchRecord(token, batch.id);
    setDeletingBatchId(null);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    await loadDetail();
    onInventoryUpdated();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0A1628]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="medicine-detail-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#0F766E] uppercase">
              Medicine &amp; Batch Details
            </p>
            <h2 id="medicine-detail-title" className="font-display text-lg font-semibold text-[#0A1628]">
              {detail?.medicine.medicineName || 'Loading...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {isLoading && !detail ? (
            <div className="flex items-center justify-center py-20 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#0F766E]" />
              Loading medicine &amp; batch records...
            </div>
          ) : (
            detail && (
              <>
                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-slate-400">Generic</span>
                      <p className="font-medium text-[#0A1628]">
                        {detail.medicine.genericName || '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Strength</span>
                      <p className="font-medium text-[#0A1628]">
                        {detail.medicine.strength || '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Form</span>
                      <p className="font-medium text-[#0A1628]">
                        {detail.medicine.dosageForm || '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400">Min Threshold</span>
                      <p className="font-medium text-[#0A1628]">
                        {detail.medicine.defaultMinThreshold} {detail.medicine.unit}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMeta((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A1628] hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickAddBatch({
                          medicineId: detail.medicine.id,
                          medicineName: detail.medicine.medicineName,
                          unit: detail.medicine.unit,
                          minimumStockLevel: detail.medicine.defaultMinThreshold,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Batch
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickRemoveStock(detail.medicine.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A1628] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#13233E]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>

                {/* Inline Edit Medicine Metadata */}
                {editingMeta && (
                  <form
                    onSubmit={handleSaveMeta}
                    className="space-y-3 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/40 p-4"
                  >
                    <p className="font-display text-xs font-semibold text-[#0A1628]">
                      Update Medicine Details &amp; Minimum Stock Level
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          Generic Name
                        </label>
                        <input
                          type="text"
                          value={genericName}
                          onChange={(e) => setGenericName(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          Strength
                        </label>
                        <input
                          type="text"
                          value={strength}
                          onChange={(e) => setStrength(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          Dosage Form
                        </label>
                        <input
                          type="text"
                          value={dosageForm}
                          onChange={(e) => setDosageForm(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">Unit</label>
                        <input
                          type="text"
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          Min Stock Level
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={minThreshold}
                          onChange={(e) => setMinThreshold(e.target.value)}
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingMeta(false)}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingMeta}
                        className="inline-flex items-center gap-1 rounded-md bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {savingMeta ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Batch Table (FEFO Ordered) */}
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#0A1628]">
                    Batch Records ({detail.batches.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ordered by earliest expiry date first (FEFO).
                  </p>

                  {editingBatchId && (
                    <form
                      onSubmit={handleSaveBatch}
                      className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                    >
                      <p className="font-display text-xs font-semibold text-[#0A1628]">
                        Edit Batch Record
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600">
                            Batch Number
                          </label>
                          <input
                            type="text"
                            value={batchNumber}
                            onChange={(e) => setBatchNumber(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600">
                            Quantity
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={batchQty}
                            onChange={(e) => setBatchQty(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600">
                            Expiry Date
                          </label>
                          <input
                            type="date"
                            value={batchExpiry}
                            onChange={(e) => setBatchExpiry(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600">
                            Supplier
                          </label>
                          <input
                            type="text"
                            value={batchSupplier}
                            onChange={(e) => setBatchSupplier(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingBatchId(null)}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingBatch}
                          className="rounded-md bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          {savingBatch ? 'Saving...' : 'Update Batch'}
                        </button>
                      </div>
                    </form>
                  )}

                  {detail.batches.length === 0 ? (
                    <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                      No batches remain for this medicine.
                    </p>
                  ) : (
                    <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F8FAFC] text-slate-500">
                          <tr className="border-b border-slate-200">
                            <th className="px-3.5 py-2.5 font-semibold">Batch #</th>
                            <th className="px-3.5 py-2.5 font-semibold">Qty</th>
                            <th className="px-3.5 py-2.5 font-semibold">Expiry</th>
                            <th className="px-3.5 py-2.5 font-semibold">Supplier</th>
                            <th className="px-3.5 py-2.5 font-semibold">Status</th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detail.batches.map((b) => (
                            <tr key={b.id} className="hover:bg-slate-50/70">
                              <td className="px-3.5 py-2.5 font-medium text-[#0A1628]">
                                <div className="flex flex-col gap-0.5">
                                  <span>{b.batchNumber}</span>
                                  {b.isFefoRecommended && (
                                    <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                                      <Sparkles className="h-2.5 w-2.5" />
                                      FEFO First
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3.5 py-2.5 font-semibold text-[#0A1628]">
                                {b.quantity} {b.unit}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono text-slate-600">
                                {b.expiryDate}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-600">
                                {b.supplierName || '—'}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span
                                  className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                    BATCH_STATUS_BADGE[b.status] ||
                                    'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {b.status.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEditBatch(b)}
                                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#0A1628]"
                                    aria-label={`Edit batch ${b.batchNumber}`}
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingBatchId === b.id}
                                    onClick={() => handleDeleteBatch(b)}
                                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                                    aria-label={`Delete batch ${b.batchNumber}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Recent Transactions for this Medicine */}
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#0A1628]">
                    Recent Transactions
                  </h3>
                  {detail.recentTransactions.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No transactions logged yet.</p>
                  ) : (
                    <ul className="mt-2.5 space-y-2">
                      {detail.recentTransactions.map((tx) => (
                        <li
                          key={tx.id}
                          className="flex items-center justify-between rounded-lg border border-slate-100 bg-[#F8FAFC] px-3.5 py-2 text-xs"
                        >
                          <div>
                            <p className="font-medium text-[#0A1628]">
                              {tx.transactionType.replace(/_/g, ' ')}{' '}
                              {tx.batchNumber ? `· ${tx.batchNumber}` : ''}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {tx.performedByName}
                              {tx.remarks ? ` · ${tx.remarks}` : ''}
                            </p>
                          </div>
                          <div className="text-right">
                            <span
                              className={`font-semibold ${
                                tx.quantity >= 0 ? 'text-[#0F766E]' : 'text-red-600'
                              }`}
                            >
                              {tx.quantity >= 0 ? `+${tx.quantity}` : tx.quantity}
                            </span>
                            <p className="text-[10px] text-slate-400">
                              {new Date(tx.transactionDate).toLocaleDateString()}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
};
