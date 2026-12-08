import React, { useEffect } from 'react';
import { X, ShieldCheck, FileText } from 'lucide-react';

export type LegalDocType = 'privacy' | 'terms' | null;

interface LegalModalProps {
  docType: LegalDocType;
  onClose: () => void;
}

/**
 * Accessible modal displaying placeholder legal documentation for Phase 1.
 */
export const LegalModal: React.FC<LegalModalProps> = ({ docType, onClose }) => {
  useEffect(() => {
    if (!docType) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [docType, onClose]);

  if (!docType) return null;

  const isPrivacy = docType === 'privacy';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1628]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
              {isPrivacy ? <ShieldCheck className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </span>
            <h2 id="legal-modal-title" className="font-display text-lg font-semibold text-[#0A1628]">
              {isPrivacy ? 'Privacy Policy' : 'Terms and Conditions'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-slate-600">
          {isPrivacy ? (
            <>
              <p className="rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#115E59]">
                Phase 1 Notice: This document outlines MEDBRIDGE&apos;s privacy commitments for the
                public website and facility onboarding interface.
              </p>
              <p>
                <strong className="font-semibold text-[#0A1628]">1. Information Collected:</strong>{' '}
                During facility manager registration, MEDBRIDGE collects your name, business email
                address, phone number, and healthcare facility details (facility name, type, city,
                and state) strictly for account verification and network onboarding.
              </p>
              <p>
                <strong className="font-semibold text-[#0A1628]">2. Credential Protection:</strong>{' '}
                Passwords are never stored in browser local storage or client-side persistence layers.
                All authentication credentials are designed to be transmitted over encrypted channels
                to verified backend authentication endpoints.
              </p>
              <p>
                <strong className="font-semibold text-[#0A1628]">3. Administrator Controls:</strong>{' '}
                Administrative access is provisioned through controlled internal governance processes
                and is separate from public facility manager registration.
              </p>
            </>
          ) : (
            <>
              <p className="rounded-lg border border-[#D1FAE5] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#115E59]">
                Phase 1 Notice: These terms govern use of the MEDBRIDGE public platform and
                authentication portal.
              </p>
              <p>
                <strong className="font-semibold text-[#0A1628]">1. Authorized Facilities:</strong>{' '}
                Public registration is restricted to authorized representatives of hospitals,
                clinics, primary healthcare centres, and accredited healthcare facilities.
              </p>
              <p>
                <strong className="font-semibold text-[#0A1628]">2. Account Responsibility:</strong>{' '}
                Facility managers are responsible for providing accurate facility identification and
                maintaining the confidentiality of their login credentials.
              </p>
              <p>
                <strong className="font-semibold text-[#0A1628]">3. Platform Scope:</strong>{' '}
                Application workspace modules—including predictive stockout intelligence, expiry
                monitoring, and inter-facility distribution—are rolled out in subsequent phases upon
                facility verification.
              </p>
            </>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-100 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#0A1628] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#13233E]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
