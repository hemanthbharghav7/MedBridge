import React, { useEffect, useState } from 'react';
import { X, AlertCircle, CheckCircle2, ClipboardPlus } from 'lucide-react';
import {
  fetchMedicineRequests,
  requestNewMedicine,
} from '../../services/inventoryService';
import type { MedicineRequestItem } from '../../types/inventory';

interface RequestMedicineModalProps {
  isOpen: boolean;
  token: string;
  onClose: () => void;
}

export const RequestMedicineModal: React.FC<RequestMedicineModalProps> = ({
  isOpen,
  token,
  onClose,
}) => {
  const [medicineName, setMedicineName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [strength, setStrength] = useState('');
  const [dosageForm, setDosageForm] = useState('');
  const [unit, setUnit] = useState('units');
  const [reason, setReason] = useState('');

  const [requests, setRequests] = useState<MedicineRequestItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadRequests = async () => {
    const res = await fetchMedicineRequests(token);
    if (res.ok && res.data) {
      setRequests(res.data.items);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccessMsg(null);
    loadRequests();
  }, [isOpen, token]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (medicineName.trim().length < 2) {
      setError('Medicine name must be at least 2 characters.');
      return;
    }

    setIsSubmitting(true);
    const res = await requestNewMedicine(token, {
      medicineName: medicineName.trim(),
      genericName: genericName.trim() || undefined,
      strength: strength.trim() || undefined,
      dosageForm: dosageForm.trim() || undefined,
      unit,
      reason: reason.trim() || undefined,
    });
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setSuccessMsg('Catalogue addition request submitted.');
    setMedicineName('');
    setGenericName('');
    setStrength('');
    setDosageForm('');
    setReason('');
    loadRequests();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1628]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-med-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
              <ClipboardPlus className="h-5 w-5" />
            </span>
            <div>
              <h2 id="request-med-title" className="font-display text-lg font-semibold text-[#0A1628]">
                Request New Medicine
              </h2>
              <p className="text-xs text-slate-500">
                Submit a request if a medicine is missing from the medicine list.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close Request Medicine modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div>
              <label className="block text-xs font-semibold text-[#0A1628]">Medicine Name *</label>
              <input
                type="text"
                value={medicineName}
                onChange={(e) => setMedicineName(e.target.value)}
                placeholder="e.g. Ceftriaxone 1g Injection"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#0A1628]">Generic Name</label>
                <input
                  type="text"
                  value={genericName}
                  onChange={(e) => setGenericName(e.target.value)}
                  placeholder="e.g. Ceftriaxone"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A1628]">Strength</label>
                <input
                  type="text"
                  value={strength}
                  onChange={(e) => setStrength(e.target.value)}
                  placeholder="e.g. 1g"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#0A1628]">Dosage Form</label>
                <input
                  type="text"
                  value={dosageForm}
                  onChange={(e) => setDosageForm(e.target.value)}
                  placeholder="e.g. Injection / Tablet"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0A1628]">Unit</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="vials / tablets / units"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0A1628]">Reason / Notes</label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Clinical need or formulation details"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-2.5 text-xs text-[#115E59]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Medicine Request'}
              </button>
            </div>
          </form>

          {requests.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <h3 className="font-display text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Facility Medicine Requests ({requests.length})
              </h3>
              <ul className="mt-2.5 space-y-2">
                {requests.map((req) => (
                  <li
                    key={req.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#0A1628]">{req.medicineName}</p>
                      <p className="text-[11px] text-slate-500">
                        {[req.genericName, req.strength, req.dosageForm].filter(Boolean).join(' · ') ||
                          'Pending review'}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 uppercase">
                      {req.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
