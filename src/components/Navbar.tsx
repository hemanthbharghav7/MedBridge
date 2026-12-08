import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { MedBridgeLogo } from './MedBridgeLogo';

const NAV_LINKS = [
  { label: 'Home', hash: '#home' },
  { label: 'About', hash: '#about' },
  { label: 'Solutions', hash: '#solutions' },
  { label: 'How It Works', hash: '#how-it-works' },
  { label: 'Contact', hash: '#contact' },
];

export const Navbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, hash: string) => {
    e.preventDefault();
    setMobileOpen(false);

    if (location.pathname !== '/') {
      navigate(`/${hash}`);
      return;
    }

    const targetId = hash.replace('#', '');
    if (targetId === 'home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const element = document.getElementById(targetId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-200 ${
        scrolled
          ? 'border-b border-slate-200/80 bg-white/95 backdrop-blur-md shadow-xs'
          : 'border-b border-slate-200/50 bg-[#F6F7F8]/95 backdrop-blur-sm'
      }`}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: MEDBRIDGE logo and brand identity */}
        <Link
          to="/"
          onClick={(e) => handleNavClick(e, '#home')}
          className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
          aria-label="MEDBRIDGE Home"
        >
          <MedBridgeLogo variant="dark" size="md" />
        </Link>

        {/* Centre: Navigation Links */}
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary Navigation">
          {NAV_LINKS.map((item) => {
            const isHomeActive =
              item.label === 'Home' && location.pathname === '/' && !location.hash;
            return (
              <a
                key={item.label}
                href={`/${item.hash}`}
                onClick={(e) => handleNavClick(e, item.hash)}
                className={`relative py-1.5 text-sm font-medium transition-colors ${
                  isHomeActive
                    ? 'text-[#0A1628]'
                    : 'text-slate-600 hover:text-[#0A1628]'
                }`}
              >
                {item.label}
                {isHomeActive && (
                  <span
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#0F766E]"
                    aria-hidden="true"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Right: Login & Get Started */}
        <div className="hidden items-center gap-3 lg:flex">
          <Link
            to="/login"
            className="rounded-lg px-4 py-2 text-sm font-semibold text-[#0A1628] transition-colors hover:bg-slate-200/60"
          >
            Login
          </Link>
          <Link
            to="/signup"
            className="inline-flex items-center justify-center rounded-lg border border-[#0A1628] bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#115E59] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2"
          >
            Get Started
          </Link>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg p-2 text-slate-700 transition-colors hover:bg-slate-200/60 hover:text-[#0A1628] lg:hidden"
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Responsive Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 shadow-lg lg:hidden">
          <nav className="flex flex-col space-y-1" aria-label="Mobile Navigation">
            {NAV_LINKS.map((item) => (
              <a
                key={item.label}
                href={`/${item.hash}`}
                onClick={(e) => handleNavClick(e, item.hash)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#0F766E]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-4">
            <Link
              to="/login"
              className="flex w-full items-center justify-center rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-[#0A1628] transition-colors hover:bg-slate-50"
            >
              Login
            </Link>
            <Link
              to="/signup"
              className="flex w-full items-center justify-center rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59]"
            >
              Get Started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};
