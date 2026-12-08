import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  AlertTriangle,
  Clock,
  Scale,
  Hourglass,
  Unlink,
  TrendingUp,
  CalendarClock,
  Share2,
  ClipboardCheck,
  BrainCircuit,
  Building2,
  PackageSearch,
  Radar,
  Route,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { HeroNetworkIllustration } from '../components/illustrations/HeroNetworkIllustration';
import { ConnectedNetworkVisual } from '../components/illustrations/ConnectedNetworkVisual';

const PROBLEM_CARDS = [
  {
    icon: AlertTriangle,
    title: 'Unexpected shortages of essential medicines',
    description:
      'A patient needs an essential medicine, but the pharmacy has run out—even while nearby facilities hold unused stock.',
  },
  {
    icon: Unlink,
    title: 'Poor visibility into medicine inventory across facilities',
    description:
      'Healthcare facilities operate without an effective way to see what is available across neighbouring pharmacies.',
  },
  {
    icon: Clock,
    title: 'Expiry of medicines due to poor demand planning',
    description:
      'Without forward-looking consumption and expiry tracking, viable medicines sit unused past their shelf life.',
  },
  {
    icon: Hourglass,
    title: 'Delayed procurement and replenishment',
    description:
      'Manual ordering slows down replenishment cycles instead of responding early to shifting demand and lead times.',
  },
  {
    icon: Scale,
    title: 'Inefficient distribution of available resources',
    description:
      'Available supplies are not predicted or allocated efficiently between surplus and shortage-prone facilities.',
  },
];

const SOLUTION_CAPABILITIES = [
  {
    icon: TrendingUp,
    title: 'Predictive Stockout Intelligence',
    description:
      'AI analyses historical medicine consumption and current inventory to predict which medicines are likely to run out and when.',
    accent: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
  },
  {
    icon: CalendarClock,
    title: 'Medicine Expiry Intelligence',
    description:
      'Identify medicines approaching expiry and recommend inventory actions to minimise avoidable wastage.',
    accent: 'bg-[#EFF6FF] text-[#0A1628] border-slate-200',
  },
  {
    icon: Share2,
    title: 'Smart Resource Redistribution',
    description:
      'Identify facilities with surplus stock and match them with facilities facing predicted shortages, considering expiry dates and transportation constraints.',
    accent: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
  },
  {
    icon: ClipboardCheck,
    title: 'Intelligent Procurement Planning',
    description:
      'Generate purchase recommendations based on consumption trends, available stock, expected demand and replenishment lead times.',
    accent: 'bg-[#EFF6FF] text-[#0A1628] border-slate-200',
  },
  {
    icon: BrainCircuit,
    title: 'AI Decision Intelligence',
    description:
      'Explain why a shortage may occur, which facilities are affected and which supply-chain action could reduce the risk.',
    accent: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    icon: Building2,
    title: 'Connect Healthcare Facilities',
    description:
      'Onboard hospitals, clinics, and primary healthcare centres onto a unified, role-governed supply network.',
  },
  {
    step: '02',
    icon: PackageSearch,
    title: 'Monitor Medicine Inventory',
    description:
      'Establish continuous visibility across essential medicine stocks, batch timelines, and facility consumption.',
  },
  {
    step: '03',
    icon: Radar,
    title: 'Predict Shortages and Identify Surplus',
    description:
      'Detect emerging stockout risks and locate underutilized or near-expiry surplus across connected facilities.',
  },
  {
    step: '04',
    icon: Route,
    title: 'Recommend Smarter Supply-chain Actions',
    description:
      'Equip teams with timely recommendations for redistribution and proactive procurement decisions.',
  },
];

const IMPACT_STATEMENTS = [
  {
    title: 'Reduced preventable stockouts',
    description:
      'Anticipating demand shifts early helps care teams secure essential medicines before critical gaps affect patients.',
  },
  {
    title: 'Better inventory visibility',
    description:
      'Replacing fragmented tracking with shared network clarity gives administrators an accurate view across facilities.',
  },
  {
    title: 'Reduced expiry-related wastage',
    description:
      'Proactive shelf-life awareness ensures medicines are utilized or reallocated while they remain safe and effective.',
  },
  {
    title: 'More efficient resource distribution',
    description:
      'Coordinating surplus and shortage inventory across neighbouring facilities maximizes the reach of existing medical supplies.',
  },
];

export const LandingPage: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace('#', '');
      if (targetId === 'home') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.getElementById(targetId);
      if (el) {
        setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
    }
  }, [location.hash]);

  return (
    <div id="home" className="min-h-screen flex flex-col bg-white text-[#0A1628]">
      <Navbar />

      <main className="flex-1">
        {/* SECTION 2: HERO */}
        <section className="relative overflow-hidden bg-[#F6F7F8] pb-16 pt-12 sm:pb-20 sm:pt-16 lg:pt-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-1 text-xs font-semibold tracking-wide text-[#0F766E]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
                MEDBRIDGE · Predict. Connect. Deliver.
              </div>

              <h1 className="text-4xl font-medium leading-[1.12] text-[#0A1628] sm:text-5xl lg:text-[3.5rem]">
                Bridging the Gap Between Medicine{' '}
                <span className="relative inline-block text-[#0F766E]">
                  Supply and Demand.
                  <svg
                    viewBox="0 0 320 14"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="pointer-events-none absolute -bottom-1.5 left-0 w-full"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 9.5C82 3.5 224 2.5 317 9"
                      stroke="#6EE7B7"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                An intelligent healthcare supply network that predicts shortages, connects facilities
                and helps ensure essential medicines reach where they are needed most.
              </p>

              {/* Hero CTAs */}
              <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row sm:gap-5">
                <Link
                  to="/signup"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#115E59] hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2 sm:w-auto"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#solutions"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-[#0A1628] transition-colors hover:border-slate-400 hover:bg-slate-50 sm:w-auto"
                >
                  <Compass className="h-4 w-4 text-[#0F766E]" />
                  Explore Platform
                </a>
              </div>
            </div>

            {/* Dominant Arched Hero Visual */}
            <div className="mt-12 sm:mt-14">
              <HeroNetworkIllustration />
            </div>
          </div>
        </section>

        {/* SECTION 3: THE PROBLEM */}
        <section id="about" className="relative bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-end gap-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <span className="text-xs font-semibold tracking-widest text-[#0F766E] uppercase">
                  The Challenge
                </span>
                <h2 className="mt-3 text-3xl font-medium leading-tight text-[#0A1628] sm:text-4xl lg:text-[2.65rem]">
                  Healthcare Should Never Run Out of What Matters.
                </h2>
              </div>
              <div className="lg:col-span-5">
                <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                  The problem isn&apos;t always that medicines don&apos;t exist. Sometimes,
                  available resources are simply not visible, predicted, or allocated efficiently.
                </p>
              </div>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-6">
              {PROBLEM_CARDS.map((item, idx) => {
                const Icon = item.icon;
                const spanClass =
                  idx < 3
                    ? 'lg:col-span-2'
                    : idx === 3
                      ? 'lg:col-span-3'
                      : 'sm:col-span-2 lg:col-span-3';
                return (
                  <div
                    key={item.title}
                    className={`group rounded-2xl border border-slate-200/90 bg-[#F8FAFC] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0F766E]/40 hover:bg-white hover:shadow-md ${spanClass}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0F766E] shadow-2xs transition-colors group-hover:border-[#A7F3D0] group-hover:bg-[#ECFDF5]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-semibold text-slate-300">0{idx + 1}</span>
                    </div>
                    <h3 className="mt-5 font-display text-base font-semibold text-[#0A1628]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 4: OUR SOLUTION */}
        <section id="solutions" className="relative overflow-hidden bg-[#F6F7F8] py-20 sm:py-24">
          {/* Geometric corner accents inspired by reference image */}
          <div
            className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-[#D1FAE5]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute bottom-0 left-16 h-20 w-20 rounded-tr-full bg-[#0F766E]/85"
            aria-hidden="true"
          />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-semibold tracking-widest text-[#0F766E] uppercase">
                Our Solution
              </span>
              <h2 className="mt-3 text-3xl font-medium leading-tight text-[#0A1628] sm:text-4xl lg:text-[2.75rem]">
                One Connected Network. Smarter Healthcare Decisions.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                Operating on digital inventory records, historical consumption data, and medicine
                expiry information to prevent shortages before stock runs out.
              </p>
            </div>

            {/* 5 Capabilities Grid: 3 top + 2 centered bottom on large screens */}
            <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-6">
              {SOLUTION_CAPABILITIES.map((cap, index) => {
                const Icon = cap.icon;
                const colSpanClass =
                  index < 3
                    ? 'lg:col-span-2'
                    : index === 3
                      ? 'lg:col-span-2 lg:col-start-2'
                      : 'lg:col-span-2';
                return (
                  <div
                    key={cap.title}
                    className={`rounded-2xl border border-slate-200/80 bg-white p-7 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0F766E]/40 hover:shadow-md ${colSpanClass}`}
                  >
                    <div
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border ${cap.accent}`}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <h3 className="mt-5 font-display text-lg font-semibold text-[#0A1628]">
                      {cap.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                      {cap.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 5: HOW IT WORKS */}
        <section id="how-it-works" className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-semibold tracking-widest text-[#0F766E] uppercase">
                How It Works
              </span>
              <h2 className="mt-3 text-3xl font-medium leading-tight text-[#0A1628] sm:text-4xl">
                Four Steps to Proactive Supply Resilience
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                A clear operational workflow connecting every facility in your regional network.
              </p>
            </div>

            <div className="relative mt-14">
              {/* Connecting horizontal line on desktop */}
              <div
                className="pointer-events-none absolute left-[12%] right-[12%] top-10 hidden h-0.5 bg-linear-to-r from-[#A7F3D0] via-[#0F766E]/40 to-[#A7F3D0] lg:block"
                aria-hidden="true"
              />

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
                {HOW_IT_WORKS_STEPS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.step}
                      className="relative flex flex-col items-start rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 transition-colors hover:border-[#0F766E]/40 hover:bg-white lg:items-center lg:text-center"
                    >
                      <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#A7F3D0] bg-white text-[#0F766E] shadow-xs">
                        <Icon className="h-7 w-7" />
                        <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#0A1628] text-[11px] font-bold text-white">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="mt-5 font-display text-base font-semibold text-[#0A1628]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: CONNECTED HEALTHCARE NETWORK */}
        <section className="bg-[#F6F7F8] py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <span className="text-xs font-semibold tracking-widest text-[#0F766E] uppercase">
                  Connected Healthcare Network
                </span>
                <h2 className="mt-3 text-3xl font-medium leading-tight text-[#0A1628] sm:text-4xl lg:text-[2.5rem]">
                  Every Facility Visible. Every Transfer Proposed With Clarity.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Using digital inventory, historical consumption, and expiry timelines across
                  facilities, MEDBRIDGE identifies shortages early and recommends stock
                  redistribution for authorised personnel—without waiting for shelves to empty:
                </p>

                <ul className="mt-6 space-y-3.5">
                  {[
                    'Identify real-time medicine availability across participating facilities',
                    'Match surplus and near-expiry stock with facilities facing predicted shortages',
                    'Generate constraint-checked transfer proposals for authorised personnel',
                  ].map((point) => (
                    <li key={point} className="flex items-start gap-3 text-sm text-[#0A1628]">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
                      <span className="leading-relaxed">{point}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-8">
                  <Link
                    to="/signup"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0A1628] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#13233E]"
                  >
                    Connect Your Facility
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-7">
                <ConnectedNetworkVisual />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7: IMPACT SECTION */}
        <section className="bg-white py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-semibold tracking-widest text-[#0F766E] uppercase">
                Designed for Lasting Impact
              </span>
              <h2 className="mt-3 text-3xl font-medium leading-tight text-[#0A1628] sm:text-4xl">
                Building a More Reliable Healthcare Supply Network.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                Every workflow inside MEDBRIDGE is built around practical operational outcomes for
                modern healthcare providers.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {IMPACT_STATEMENTS.map((impact, index) => (
                <div
                  key={impact.title}
                  className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 transition-colors hover:border-[#0F766E]/40 hover:bg-[#ECFDF5]/40"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-xs font-bold text-white">
                    0{index + 1}
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold text-[#0A1628]">
                    {impact.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {impact.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 8: FINAL CTA */}
        <section className="bg-white pb-20 pt-4 sm:pb-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-[#0A1628] px-6 py-14 text-center shadow-xl sm:px-12 sm:py-16">
              {/* Subtle geometric shapes matching reference */}
              <div
                className="pointer-events-none absolute -left-12 -top-12 h-44 w-44 rounded-full bg-[#0F766E]/30"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -bottom-14 -right-10 h-52 w-52 rounded-full bg-[#6EE7B7]/15"
                aria-hidden="true"
              />

              <div className="relative mx-auto max-w-2xl">
                <span className="inline-block rounded-full border border-[#0F766E] bg-[#13233E] px-3.5 py-1 text-xs font-semibold tracking-wide text-[#A7F3D0]">
                  Predict. Connect. Deliver.
                </span>
                <h2 className="mt-5 text-3xl font-medium leading-tight text-white sm:text-4xl lg:text-[2.6rem]">
                  Let&apos;s Make Essential Medicines Available Where They Matter Most.
                </h2>
                <p className="mt-4 text-base text-slate-300">
                  Join a smarter, more connected healthcare supply network.
                </p>
                <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    to="/signup"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#14B8A6] hover:text-[#060D1A] sm:w-auto"
                  >
                    Get Started with MEDBRIDGE
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex w-full items-center justify-center rounded-lg border border-slate-700 bg-[#13233E] px-6 py-3.5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white sm:w-auto"
                  >
                    Sign In to Existing Account
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
};
