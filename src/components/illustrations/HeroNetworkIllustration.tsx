import React from 'react';
import { Building2, HeartPulse, ArrowRight } from 'lucide-react';

/**
 * Clean, minimal hero visual representing connected healthcare facilities
 * bridged by MEDBRIDGE without visual clutter.
 */
export const HeroNetworkIllustration: React.FC = () => {
  return (
    <div className="mx-auto w-full max-w-4xl select-none">
      <div className="rounded-2xl border border-slate-200/90 bg-white px-6 py-7 shadow-sm sm:px-10 sm:py-9">
        <div className="flex flex-col items-center justify-between gap-5 md:flex-row md:gap-4">
          {/* Left Node: Surplus Facility */}
          <div className="flex w-full items-center gap-3.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3.5 md:w-auto md:min-w-[225px]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
              <Building2 className="h-5 w-5" />
            </span>
            <div className="text-left">
              <p className="font-display text-sm font-semibold text-[#0A1628]">Surplus Facility</p>
              <p className="text-xs text-slate-500">Unused or near-expiry stock</p>
            </div>
          </div>

          {/* Simple Connector */}
          <div className="flex items-center gap-2 text-[#0F766E]" aria-hidden="true">
            <span className="hidden h-px w-8 bg-[#A7F3D0] md:block" />
            <ArrowRight className="h-4 w-4 rotate-90 md:rotate-0" />
          </div>

          {/* Center: MEDBRIDGE Hub */}
          <div className="flex items-center gap-3 rounded-xl border border-[#0F766E]/25 bg-[#0A1628] px-5 py-3.5 text-white shadow-xs">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M12 6V18M6 12H18"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <div className="text-left">
              <p className="font-display text-sm font-bold tracking-tight">MEDBRIDGE</p>
              <p className="text-[11px] text-[#A7F3D0]">Predict · Connect · Deliver</p>
            </div>
          </div>

          {/* Simple Connector */}
          <div className="flex items-center gap-2 text-[#0F766E]" aria-hidden="true">
            <ArrowRight className="h-4 w-4 rotate-90 md:rotate-0" />
            <span className="hidden h-px w-8 bg-[#A7F3D0] md:block" />
          </div>

          {/* Right Node: Shortage-Risk Facility */}
          <div className="flex w-full items-center gap-3.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3.5 md:w-auto md:min-w-[225px]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
              <HeartPulse className="h-5 w-5" />
            </span>
            <div className="text-left">
              <p className="font-display text-sm font-semibold text-[#0A1628]">Shortage-Risk Facility</p>
              <p className="text-xs text-slate-500">Matched before stock runs out</p>
            </div>
          </div>
        </div>
      </div>

      {/* Clean audience strip directly below */}
      <div className="mx-auto mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 text-xs font-medium text-slate-500">
        <span className="text-[#0A1628]">Hospitals</span>
        <span className="text-slate-300" aria-hidden="true">•</span>
        <span className="text-[#0A1628]">Clinics</span>
        <span className="text-slate-300" aria-hidden="true">•</span>
        <span>Primary Healthcare Centres</span>
        <span className="text-slate-300" aria-hidden="true">•</span>
        <span>Healthcare Administrators</span>
        <span className="text-slate-300" aria-hidden="true">•</span>
        <span>Facility Managers</span>
      </div>
    </div>
  );
};
