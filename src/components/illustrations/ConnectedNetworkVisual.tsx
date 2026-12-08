import React from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';

const EXAMPLE_INVENTORY = [
  { medicine: 'Medicine X', a: '5 units', b: '100 units', c: '20 units', highlight: true },
  { medicine: 'Medicine Y', a: '80 units', b: '10 units', c: '15 units', highlight: false },
  { medicine: 'Medicine Z', a: '20 units', b: '15 units', c: '120 units', highlight: false },
];

/**
 * Clean, simple illustrative example showing how MEDBRIDGE analyses
 * simulated multi-facility inventory to recommend stock redistribution.
 */
export const ConnectedNetworkVisual: React.FC = () => {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <p className="font-display text-sm font-semibold text-[#0A1628]">
            Illustrative Facility Snapshot
          </p>
          <p className="text-xs text-slate-500">
            Simulated inventory comparison across three facilities
          </p>
        </div>
        <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-semibold text-[#0F766E]">
          Example Workflow
        </span>
      </div>

      {/* Simple Inventory Matrix */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2.5 pr-3 font-semibold">Medicine</th>
              <th className="px-3 py-2.5 font-semibold">Facility A</th>
              <th className="px-3 py-2.5 font-semibold">Facility B</th>
              <th className="pl-3 py-2.5 font-semibold">Facility C</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {EXAMPLE_INVENTORY.map((row) => (
              <tr key={row.medicine} className={row.highlight ? 'bg-[#ECFDF5]/60' : ''}>
                <td className="py-3 pr-3 font-medium text-[#0A1628]">{row.medicine}</td>
                <td
                  className={`px-3 py-3 ${
                    row.highlight ? 'font-semibold text-amber-700' : 'text-slate-600'
                  }`}
                >
                  {row.a}
                </td>
                <td
                  className={`px-3 py-3 ${
                    row.highlight ? 'font-semibold text-[#0F766E]' : 'text-slate-600'
                  }`}
                >
                  {row.b}
                </td>
                <td className="pl-3 py-3 text-slate-600">{row.c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* AI Recommendation Summary */}
      <div className="mt-5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/70 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E]">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>MEDBRIDGE Decision Summary (Medicine X)</span>
        </div>
        <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#0A1628]">
          <li>• Facility A is projected to run out of Medicine X in 4 days.</li>
          <li>• Facility B holds 100 units, with part of the stock nearing expiry.</li>
          <li className="flex items-start gap-1.5 font-medium text-[#115E59]">
            <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Checks stock constraints and prepares a transfer proposal from Facility B to
              Facility A for authorised personnel.
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
};
