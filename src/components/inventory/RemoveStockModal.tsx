import React, { useEffect, useState } from 'react';
import { X, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import {
  fetchMedicineDetail,
  removeMedicineStock,
} from '../../services/inventoryService';
import type {
  InventoryMedicineRow,
  MedicineBatchDetail,
  RemoveTransactionType,
} from '../../types/inventory';

interface RemoveStockModalProps {
  isOpen: boolean;
  token: string;
  medicines: InventoryMedicineRow[];
  initialMedicineId?: number | null;
  onClose: () => void;
  onSuccess: () => void;
}

const TRANSACTION_OPTIONS: Array<{ value: RemoveTransactionType; label: string }> = [
  { value: 'dispensed', label: 'Dispensed' },
  { value: 'internal_usage', label: 'Internal Usage' },
  { value: 'damaged', label: 'Damaged' },
  { value: 'expired', label: 'Expired' },
  { value: 'adjustment', label: 'Adjustment' },
];

export const RemoveStockModal: React.FC<RemoveStockModalProps> = ({
  isOpen,
  token,
  medicines,
  initialMedicineId,
  onClose,
  onSuccess,
}) => {
  const [selectedMedicineId, setSelectedMedicineId] = useState<string>('');
  const [batches, setBatches] = useState<MedicineBatchDetail[]>([]);
  const [isLoadingBatches, setIsLoadingBatches] = useState(false);

  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [quantity, setQuantity] = useState('');
  const [transactionType, setTransactionType] = useState<RemoveTransactionType>('dispensed');
  const [remarks, setRemarks] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setQuantity('');
    setRemarks('');
    setTransactionType('dispensed');
    setSelectedBatchId('');

    const defaultMed =
      initialMedicineId || (medicines.length > 0 ? medicines[0].medicineId : null);
    setSelectedMedicineId(defaultMed ? String(defaultMed) : '');
  }, [isOpen, initialMedicineId, medicines]);

  useEffect(() => {
    if (!isOpen || !selectedMedicineId) {
      setBatches([]);
      setSelectedBatchId('');
      return;
    }

    let active = true;
    setIsLoadingBatches(true);
    fetchMedicineDetail(token, Number(selectedMedicineId))
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data) {
          const availableBatches = res.data.batches.filter((b) => b.quantity > 0);
          setBatches(availableBatches);
          const fefo = availableBatches.find((b) => b.isFefoRecommended) || availableBatches[0];
          setSelectedBatchId(fefo ? String(fefo.id) : '');
        } else {
          setBatches([]);
          setSelectedBatchId('');
        }
      })
      .finally(() => {
        if (active) setIsLoadingBatches(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, selectedMedicineId, token]);

  if (!isOpen) return null;

  const selectedBatch = batches.find((b) => String(b.id) === selectedBatchId) || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedMedicineId) {
      setError('Select a medicine.');
      return;
    }
    if (!selectedBatch) {
      setError('No batch with available stock is selected.');
      return;
    }

    const qtyNum = Number(quantity);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setError('Quantity must be a positive whole number.');
      return;
    }
    if (qtyNum > selectedBatch.quantity) {
      setError(
        `Cannot remove ${qtyNum} units. Selected batch (${selectedBatch.batchNumber}) only has ${selectedBatch.quantity} available.`,
      );
      return;
    }

    setIsSubmitting(true);
    const res = await removeMedicineStock(token, {
      batchId: selectedBatch.id,
      quantity: qtyNum,
      transactionType,
      remarks: remarks.trim() || undefined,
    });
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    onSuccess();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1628]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="remove-stock-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 id="remove-stock-title" className="font-display text-lg font-semibold text-[#0A1628]">
              Remove Medicine Stock
            </h2>
            <p className="text-xs text-slate-500">
              FEFO (First Expiry, First Out) batch selection is recommended automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close Remove Stock modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto px-6 py-5" noValidate>
          <div>
            <label htmlFor="rem-med" className="block text-xs font-semibold text-[#0A1628]">
              Medicine *
            </label>
            <select
              id="rem-med"
              value={selectedMedicineId}
              onChange={(e) => setSelectedMedicineId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
            >
              {medicines.length === 0 ? (
                <option value="">No medicines in inventory</option>
              ) : (
                medicines.map((med) => (
                  <option key={med.medicineId} value={med.medicineId}>
                    {med.medicineName} ({med.totalAvailableQuantity} {med.unit} usable)
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="rem-batch" className="block text-xs font-semibold text-[#0A1628]">
                Batch (Ordered by FEFO) *
              </label>
              {selectedBatch?.isFefoRecommended && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                  <Sparkles className="h-3 w-3" />
                  FEFO Recommended
                </span>
              )}
            </div>
            <div className="relative mt-1.5">
              <select
                id="rem-batch"
                value={selectedBatchId}
                disabled={isLoadingBatches || batches.length === 0}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5] disabled:bg-slate-50"
              >
                {batches.length === 0 ? (
                  <option value="">
                    {isLoadingBatches ? 'Loading batches...' : 'No batches with positive quantity'}
                  </option>
                ) : (
                  batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchNumber} — Qty: {b.quantity} {b.unit} · Exp: {b.expiryDate}
                      {b.isFefoRecommended ? ' (FEFO)' : ''}
                    </option>
                  ))
                )}
              </select>
              {isLoadingBatches && (
                <Loader2 className="absolute right-8 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#0F766E]" />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rem-qty" className="block text-xs font-semibold text-[#0A1628]">
                Quantity to Remove *
              </label>
              <input
                id="rem-qty"
                type="number"
                min={1}
                max={selectedBatch?.quantity || undefined}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder={selectedBatch ? `Max ${selectedBatch.quantity}` : 'Enter quantity'}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>

            <div>
              <label htmlFor="rem-type" className="block text-xs font-semibold text-[#0A1628]">
                Transaction Type *
              </label>
              <select
                id="rem-type"
                value={transactionType}
                onChange={(e) => setTransactionType(e.target.value as RemoveTransactionType)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              >
                {TRANSACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rem-remarks" className="block text-xs font-semibold text-[#0A1628]">
              Remarks <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="rem-remarks"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Ward dispense note, damage reason, or adjustment details"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedBatch}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0A1628] px-5 py-2 text-xs font-semibold text-white hover:bg-[#13233E] disabled:opacity-60"
            >
              {isSubmitting ? 'Processing...' : 'Confirm Stock Removal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
