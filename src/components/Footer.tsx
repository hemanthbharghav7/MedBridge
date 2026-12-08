import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Building2 } from 'lucide-react';
import { MedBridgeLogo } from './MedBridgeLogo';
import { LegalModal, type LegalDocType } from './LegalModal';

export const Footer: React.FC = () => {
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const handleSectionLink = (e: React.MouseEvent<HTMLAnchorElement>, hash: string) => {
    e.preventDefault();
    if (location.pathname !== '/') {
      navigate(`/${hash}`);
      return;
    }
    const targetId = hash.replace('#', '');
    if (targetId === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(targetId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <footer id="contact" className="border-t border-slate-800 bg-[#0A1628] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
            {/* Brand & Description */}
            <div className="lg:col-span-5">
              <MedBridgeLogo variant="light" showTagline size="md" />
              <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
                MEDBRIDGE is an AI-powered healthcare supply-chain intelligence platform designed
                to connect healthcare facilities, predict essential medicine shortages, and improve
                medicine distribution across hospitals, clinics, and primary healthcare centres.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-[#13233E]/70 px-3.5 py-1.5 text-xs font-medium text-[#A7F3D0]">
                <span className="h-2 w-2 rounded-full bg-[#14B8A6]" />
                Public Portal &amp; Facility Onboarding — Phase 1
              </div>
            </div>

            {/* Navigation Links */}
            <div className="lg:col-span-3">
              <h3 className="font-display text-xs font-semibold tracking-wider text-white uppercase">
                Platform
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <a
                    href="/#home"
                    onClick={(e) => handleSectionLink(e, '#home')}
                    className="text-slate-400 transition-colors hover:text-[#6EE7B7]"
                  >
                    Home
                  </a>
                </li>
                <li>
                  <a
                    href="/#about"
                    onClick={(e) => handleSectionLink(e, '#about')}
                    className="text-slate-400 transition-colors hover:text-[#6EE7B7]"
                  >
                    About &amp; Problem
                  </a>
                </li>
                <li>
                  <a
                    href="/#solutions"
                    onClick={(e) => handleSectionLink(e, '#solutions')}
                    className="text-slate-400 transition-colors hover:text-[#6EE7B7]"
                  >
                    Solutions
                  </a>
                </li>
                <li>
                  <a
                    href="/#how-it-works"
                    onClick={(e) => handleSectionLink(e, '#how-it-works')}
                    className="text-slate-400 transition-colors hover:text-[#6EE7B7]"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <Link
                    to="/login"
                    className="text-slate-400 transition-colors hover:text-[#6EE7B7]"
                  >
                    Facility &amp; Admin Login
                  </Link>
                </li>
              </ul>
            </div>

            {/* Contact & Onboarding Section (No invented contact info) */}
            <div className="lg:col-span-4">
              <h3 className="font-display text-xs font-semibold tracking-wider text-white uppercase">
                Contact &amp; Onboarding
              </h3>
              <div className="mt-4 rounded-xl border border-slate-800 bg-[#13233E]/60 p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F766E]/25 text-[#6EE7B7]">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">
                      Connect Your Healthcare Facility
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      Hospitals, clinics, and primary healthcare centres can request onboarding by
                      creating a facility manager account.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <Link
                        to="/signup"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#6EE7B7] transition-colors hover:text-[#D1FAE5]"
                      >
                        Register Facility
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                      <span className="text-slate-600" aria-hidden="true">
                        |
                      </span>
                      <Link
                        to="/login?role=admin"
                        className="text-xs font-medium text-slate-300 transition-colors hover:text-white"
                      >
                        Admin Portal Entry
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-slate-800/90 pt-8 text-xs text-slate-400 sm:flex-row sm:items-center">
            <p>&copy; {new Date().getFullYear()} MEDBRIDGE. All rights reserved.</p>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => setLegalDoc('privacy')}
                className="transition-colors hover:text-white"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalDoc('terms')}
                className="transition-colors hover:text-white"
              >
                Terms and Conditions
              </button>
            </div>
          </div>
        </div>
      </footer>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </>
  );
};
