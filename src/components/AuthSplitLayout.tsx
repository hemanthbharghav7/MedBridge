import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Building2, Sparkles, ArrowLeftRight } from 'lucide-react';
import { MedBridgeLogo } from './MedBridgeLogo';

interface AuthSplitLayoutProps {
  children: React.ReactNode;
  asideBadge: string;
  asideTitle: string;
  asideDescription: string;
}

/**
 * Clean split-screen shell used by Login and Sign Up pages.
 * Keeps consistent MEDBRIDGE editorial typography, deep navy + deep teal + mint palette.
 */
export const AuthSplitLayout: React.FC<AuthSplitLayoutProps> = ({
  children,
  asideBadge,
  asideTitle,
  asideDescription,
}) => {
  return (
    <div className="min-h-screen bg-[#F6F7F8] lg:grid lg:grid-cols-12">
      {/* Form Column */}
      <div className="flex flex-col justify-between bg-white px-4 py-8 sm:px-8 lg:col-span-7 lg:px-14 xl:px-20">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            aria-label="Back to MEDBRIDGE home"
          >
            <MedBridgeLogo variant="dark" size="md" />
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0A1628]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>

        <div className="mx-auto my-10 w-full max-w-lg">{children}</div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5 text-xs text-slate-500">
          <span>MEDBRIDGE · Predict. Connect. Deliver.</span>
          <span>Phase 1 Public Authentication</span>
        </div>
      </div>

      {/* Healthcare Supply-Chain Visual Aside */}
      <aside className="relative hidden overflow-hidden bg-[#0A1628] p-12 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        {/* Subtle technical grid */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <pattern id="auth-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#A7F3D0" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#auth-grid)" />
        </svg>

        {/* Geometric corner shapes matching reference aesthetic */}
        <div
          className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-[#0F766E]/35"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-[#6EE7B7]/12"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#0F766E] bg-[#13233E] px-3.5 py-1 text-xs font-semibold text-[#A7F3D0]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#6EE7B7]" />
            {asideBadge}
          </span>

          <h2 className="mt-6 text-3xl font-medium leading-tight text-white xl:text-4xl">
            {asideTitle}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">{asideDescription}</p>
        </div>

        {/* Subtle Connected Healthcare Facility Visual */}
        <div className="relative z-10 my-8 rounded-2xl border border-slate-800 bg-[#13233E]/85 p-6 shadow-xl">
          <svg
            viewBox="0 0 340 130"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-auto"
            aria-hidden="true"
          >
            <path d="M55 65 H285" stroke="#1E3A5F" strokeWidth="2.5" />
            <path d="M55 65 H285" stroke="#14B8A6" strokeWidth="2" className="animate-dash-flow" />

            {/* Left facility */}
            <circle cx="55" cy="65" r="24" fill="#0A1628" stroke="#28436B" strokeWidth="2" />
            <circle cx="55" cy="65" r="9" fill="#6EE7B7" />

            {/* Centre bridge hub */}
            <circle cx="170" cy="65" r="30" fill="#0F766E" stroke="#A7F3D0" strokeWidth="2" />
            <path
              d="M170 54V76M159 65H181"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Right facility */}
            <circle cx="285" cy="65" r="24" fill="#0A1628" stroke="#28436B" strokeWidth="2" />
            <circle cx="285" cy="65" r="9" fill="#14B8A6" />
          </svg>

          <div className="mt-4 space-y-2.5 border-t border-slate-800 pt-4">
            <div className="flex items-center gap-2.5 text-xs text-slate-200">
              <Sparkles className="h-4 w-4 shrink-0 text-[#6EE7B7]" />
              <span>Proactive shortage prediction &amp; expiry awareness</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-slate-200">
              <ArrowLeftRight className="h-4 w-4 shrink-0 text-[#6EE7B7]" />
              <span>Coordinated surplus sharing across connected facilities</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-slate-200">
              <Building2 className="h-4 w-4 shrink-0 text-[#6EE7B7]" />
              <span>Designed for hospitals, clinics, and primary care centres</span>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          Credentials are never persisted locally. Facility workspaces open in upcoming release
          phases.
        </p>
      </aside>
    </div>
  );
};
