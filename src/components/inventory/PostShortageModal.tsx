import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Search, Pill, AlertCircle, Megaphone } from 'lucide-react';
import { loadMedicineNames, searchMedicineNames } from '../../services/medicineService';
import { postShortageNeed } from '../../services/intelligenceProcurementService';
import type { ShortageUrgency } from '../../types/intelligenceProcurement';

interface PostShortageModalProps {
  isOpen: boolean;
  token: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const PostShortageModal: React.FC<PostShortageModalProps> = ({
  isOpen,
  token,
  onClose,
  onSuccess,
}) => {
  const [csvNames, setCsvNames] = useState<string[]>([]);
  const [medicineName, setMedicineName] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [quantityNeeded, setQuantityNeeded] = useState('');
  const [unit, setUnit] = useState('units');
  const [urgency, setUrgency] = useState<ShortageUrgency>('high');
  const [neededByDate, setNeededByDate] = useState('');
  const [notes, setNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setMedicineName('');
    setQuantityNeeded('');
    setUnit('units');
    setUrgency('high');
    setNeededByDate('');
    setNotes('');
    loadMedicineNames().then(setCsvNames).catch(() => setCsvNames([]));
  }, [isOpen]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const suggestions = useMemo(
    () => searchMedicineNames(csvNames, medicineName, 8),
    [csvNames, medicineName],
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (medicineName.trim().length < 2) {
      setError('Enter the needed medicine name.');
      return;
    }
    const qty = Number(quantityNeeded);
    if (!Number.isInteger(qty) || qty <= 0) {
      setError('Quantity needed must be a positive whole number.');
      return;
    }

    setIsSubmitting(true);
    const res = await postShortageNeed(token, {
      medicineName: medicineName.trim(),
      quantityNeeded: qty,
      unit: unit.trim() || 'units',
      urgency,
      neededByDate: neededByDate || undefined,
      notes: notes.trim() || undefined,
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
      aria-labelledby="post-shortage-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
              <Megaphone className="h-5 w-5" />
            </span>
            <div>
              <h2 id="post-shortage-title" className="font-display text-lg font-semibold text-[#0A1628]">
                Post Shortage Need
              </h2>
              <p className="text-xs text-slate-500">
                Broadcast needed medicine so nearby facilities with surplus can assist.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5" noValidate>
          <div className="relative" ref={dropdownRef}>
            <label className="block text-xs font-semibold text-[#0A1628]">
              Medicine Needed *
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={medicineName}
                onFocus={() => setIsDropdownOpen(true)}
                onChange={(e) => {
                  setMedicineName(e.target.value);
                  setIsDropdownOpen(true);
                }}
                placeholder="Search medicine or type name with mg..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>

            {isDropdownOpen && suggestions.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                {suggestions.map((name) => (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => {
                        setMedicineName(name);
                        setIsDropdownOpen(false);
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs text-[#0A1628] hover:bg-[#ECFDF5]"
                    >
                      <Pill className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                      <span>{name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#0A1628]">Qty Needed *</label>
              <input
                type="number"
                min={1}
                step={1}
                value={quantityNeeded}
                onChange={(e) => setQuantityNeeded(e.target.value)}
                placeholder="e.g. 50"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A1628]">Unit</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="units / tablets"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0A1628]">Urgency</label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as ShortageUrgency)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A1628]"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A1628]">
              Needed By Date <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              type="date"
              value={neededByDate}
              onChange={(e) => setNeededByDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0A1628]">
              Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Clinical urgency or pickup details"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628]"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
            >
              {isSubmitting ? 'Posting...' : 'Broadcast Shortage Need'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
