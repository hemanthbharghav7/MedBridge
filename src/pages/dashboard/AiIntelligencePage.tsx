import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Activity,
  GitBranch,
  Info,
  Loader2,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  askAiAssistant,
  fetchAiIntelligence,
  generateGeminiExplanation,
} from '../../services/intelligenceProcurementService';
import type { AiIntelligenceResponse } from '../../types/intelligenceProcurement';

const RISK_BADGE: Record<string, string> = {
  critical: 'bg-red-50 text-red-700 border-red-200',
  high: 'bg-amber-50 text-amber-800 border-amber-200',
  moderate: 'bg-blue-50 text-[#0A1628] border-blue-200',
  low: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
};

export const AiIntelligencePage: React.FC = () => {
  const { token } = useFacilitySession();

  const [data, setData] = useState<AiIntelligenceResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [aiMeta, setAiMeta] = useState<{ usedGemini: boolean; note?: string } | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);

  const [questionInput, setQuestionInput] = useState('');
  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [askNote, setAskNote] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  const loadIntelligence = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    const res = await fetchAiIntelligence(token);
    setIsLoading(false);

    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }
    setData(res.data);
  }, [token]);

  useEffect(() => {
    loadIntelligence();
  }, [loadIntelligence]);

  const handleGenerateGemini = async () => {
    if (!token) return;
    setIsExplaining(true);
    const res = await generateGeminiExplanation(token);
    setIsExplaining(false);

    if (!res.ok || !res.data) {
      setAiMeta({ usedGemini: false, note: res.message });
      setAiExplanation(data?.deterministicSummary || null);
      return;
    }

    setAiExplanation(res.data.explanation);
    setAiMeta({
      usedGemini: res.data.usedGemini,
      note: res.data.usedGemini
        ? `Generated via ${res.data.model || 'Gemini'} using validated facility numbers.`
        : res.data.fallbackReason,
    });
  };

  const handleAskQuestion = async (qText?: string) => {
    const q = (qText ?? questionInput).trim();
    if (!token || q.length < 3) return;
    if (qText) setQuestionInput(qText);
    setIsAsking(true);
    setAskAnswer(null);
    setAskNote(null);

    const res = await askAiAssistant(token, q);
    setIsAsking(false);

    if (!res.ok || !res.data) {
      setAskAnswer(res.message || 'Unable to answer right now.');
      return;
    }

    setAskAnswer(res.data.answer);
    setAskNote(
      res.data.usedGemini
        ? 'Answered using live facility stock data'
        : res.data.fallbackReason || 'Answered using live facility stock data',
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">
            AI Intelligence Centre
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Data-backed supply situation report, root cause analysis, stockout estimates, and
            what-if scenarios.
          </p>
        </div>

        <button
          type="button"
          onClick={loadIntelligence}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A1628] hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Analysis
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading && !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
          Computing facility supply intelligence from MySQL...
        </div>
      ) : (
        data && (
          <>
            {/* A. FACILITY SITUATION REPORT */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                    A. Facility Situation Report
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-semibold text-[#0A1628]">
                    {data.situationReport.facilityName} · {data.situationReport.location}
                  </h2>
                </div>
                <span className="rounded-full bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-slate-600">
                  Avg Supplier Lead Time: {data.situationReport.leadTimeDays} days
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl bg-[#F8FAFC] p-3.5">
                  <p className="text-[11px] text-slate-500">Medicines</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#0A1628]">
                    {data.situationReport.totalMedicines}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3.5">
                  <p className="text-[11px] text-slate-500">Usable Units</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#0F766E]">
                    {data.situationReport.totalUsableUnits.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl bg-red-50/70 p-3.5">
                  <p className="text-[11px] text-red-700">Critical Stock</p>
                  <p className="mt-1 font-display text-xl font-bold text-red-700">
                    {data.situationReport.criticalCount}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50/70 p-3.5">
                  <p className="text-[11px] text-amber-800">Low Stock</p>
                  <p className="mt-1 font-display text-xl font-bold text-amber-800">
                    {data.situationReport.lowStockCount}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50/70 p-3.5">
                  <p className="text-[11px] text-amber-800">Near Expiry (≤30d)</p>
                  <p className="mt-1 font-display text-xl font-bold text-amber-800">
                    {data.situationReport.nearExpiryMedicines}
                  </p>
                </div>
                <div className="rounded-xl bg-[#ECFDF5] p-3.5">
                  <p className="text-[11px] text-[#115E59]">Open Needs</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#0F766E]">
                    {data.situationReport.openShortageNeeds}
                  </p>
                </div>
              </div>
            </section>

            {/* F. AI EXPLANATIONS (Backend Gemini + Validated Fallback) */}
            <section className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-white">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                      F. Plain-English Stock Summary
                    </p>
                    <p className="text-xs text-[#115E59]">
                      Clear explanation of your live stock numbers without technical jargon.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateGemini}
                  disabled={isExplaining}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0A1628] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13233E] disabled:opacity-60"
                >
                  {isExplaining ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#6EE7B7]" />
                  )}
                  {isExplaining ? 'Generating Briefing...' : 'Generate AI Briefing'}
                </button>
              </div>

              <div className="mt-4 rounded-xl border border-[#A7F3D0] bg-white p-4 text-sm leading-relaxed text-[#0A1628] whitespace-pre-line">
                {aiExplanation || data.deterministicSummary}
              </div>

              {/* Interactive Ask AI Assistant */}
              <div className="mt-5 border-t border-[#A7F3D0] pt-4">
                <p className="text-xs font-bold text-[#0F766E] uppercase tracking-wider">
                  Ask MedBridge AI About Your Stock
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    'What needs my attention today?',
                    'Which medicines are expiring soon?',
                    'Which medicines are running low?',
                    'What should I order next?',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={isAsking}
                      onClick={() => void handleAskQuestion(preset)}
                      className="rounded-full border border-[#A7F3D0] bg-white px-3 py-1 text-[11px] font-medium text-[#0F766E] hover:bg-[#0F766E] hover:text-white transition disabled:opacity-50"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAskQuestion();
                  }}
                  className="mt-3 flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    placeholder="Ask a question about your stock, expiries, or orders..."
                    className="flex-1 rounded-xl border border-[#A7F3D0] bg-white px-3.5 py-2 text-xs text-slate-800 focus:border-[#0F766E] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isAsking || questionInput.trim().length < 3}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
                  >
                    {isAsking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {isAsking ? 'Thinking...' : 'Ask AI'}
                  </button>
                </form>

                {askAnswer && (
                  <div className="mt-3 rounded-xl border border-[#A7F3D0] bg-white p-3.5 text-xs leading-relaxed text-[#0A1628] whitespace-pre-line">
                    <p>{askAnswer}</p>
                    {askNote && <p className="mt-1.5 text-[11px] text-slate-400">{askNote}</p>}
                  </div>
                )}
              </div>

              {aiMeta?.note && (
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#115E59]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                  <span>{aiMeta.note}</span>
                </p>
              )}
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* B. ROOT CAUSE ANALYSIS */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
                <p className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                  B. Root Cause Analysis
                </p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-[#0A1628]">
                  Data-Supported Shortage Drivers
                </h2>

                {data.rootCauses.length === 0 ? (
                  <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    No active shortage drivers detected in current inventory and consumption data.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {data.rootCauses.map((rc) => (
                      <div
                        key={rc.medicineId}
                        className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#0A1628]">
                              {rc.medicineName}
                            </p>
                            <span className="font-mono text-[10px] text-[#0F766E]">
                              {rc.medicineCode}
                            </span>
                          </div>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              RISK_BADGE[rc.riskLevel] || RISK_BADGE.moderate
                            }`}
                          >
                            {rc.riskLevel}
                          </span>
                        </div>
                        <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700">
                          {rc.causes.map((c, idx) => (
                            <li key={idx}>
                              <strong className="text-[#0A1628]">{c.factor}:</strong>{' '}
                              {c.evidence}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* D. RECOMMENDED ACTIONS */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
                <p className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                  D. Recommended Actions
                </p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-[#0A1628]">
                  Prioritized Supply-Chain Decisions
                </h2>

                {data.recommendedActions.length === 0 ? (
                  <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    No urgent actions required right now.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2.5">
                    {data.recommendedActions.map((act, idx) => (
                      <li
                        key={`${act.medicineId}-${idx}`}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[#0A1628]">
                              {act.actionType}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs font-medium text-[#0F766E]">
                              {act.medicineName}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{act.reason}</p>
                        </div>
                        <Link
                          to={act.targetRoute}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A1628] hover:bg-slate-50"
                        >
                          Open
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* C. STOCKOUT PREDICTIONS */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                    C. Stockout Predictions (Estimates)
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-semibold text-[#0A1628]">
                    Estimated Coverage &amp; Predicted Stockout Dates
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Activity className="h-3.5 w-3.5 text-[#0F766E]" />
                  All predictions are estimates based on recorded consumption
                </span>
              </div>

              {data.stockoutPredictions.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">No medicines in inventory.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Medicine</th>
                        <th className="px-3.5 py-2.5 font-semibold">Available Qty</th>
                        <th className="px-3.5 py-2.5 font-semibold">Avg Daily Usage</th>
                        <th className="px-3.5 py-2.5 font-semibold">Est. Coverage</th>
                        <th className="px-3.5 py-2.5 font-semibold">Predicted Stockout (Est.)</th>
                        <th className="px-3.5 py-2.5 font-semibold">Lead Time</th>
                        <th className="px-3.5 py-2.5 font-semibold">Risk Level</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.stockoutPredictions.map((p) => (
                        <tr key={p.medicineId} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-3">
                            <p className="font-semibold text-[#0A1628]">{p.medicineName}</p>
                            <span className="font-mono text-[10px] text-[#0F766E]">
                              {p.medicineCode}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 font-medium">
                            {p.availableQuantity} {p.unit}
                          </td>
                          <td className="px-3.5 py-3 text-slate-600">
                            {p.avgDailyConsumption !== null
                              ? `${p.avgDailyConsumption} ${p.unit}/day`
                              : 'Insufficient history'}
                          </td>
                          <td className="px-3.5 py-3 text-slate-700">
                            {p.estimatedCoverageDays !== null
                              ? `~${p.estimatedCoverageDays} day(s)`
                              : '—'}
                          </td>
                          <td className="px-3.5 py-3 font-mono text-xs text-slate-700">
                            {p.predictedStockoutDate ? `~${p.predictedStockoutDate}` : '—'}
                          </td>
                          <td className="px-3.5 py-3 text-slate-600">{p.leadTimeDays} days</td>
                          <td className="px-3.5 py-3">
                            <span
                              className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                                RISK_BADGE[p.riskLevel] || RISK_BADGE.low
                              }`}
                            >
                              {p.riskLevel}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* E. WHAT-IF ANALYSIS */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[#0F766E]" />
                <div>
                  <p className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                    E. What-If Analysis (Estimates)
                  </p>
                  <h2 className="font-display text-base font-semibold text-[#0A1628]">
                    Projected Outcomes Across Intervention Scenarios
                  </h2>
                </div>
              </div>

              {data.whatIfAnalysis.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  No at-risk medicines require scenario simulation right now.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.whatIfAnalysis.map((item) => (
                    <div
                      key={item.medicineId}
                      className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                    >
                      <p className="font-display text-sm font-semibold text-[#0A1628]">
                        {item.medicineName}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                        <Info className="h-3 w-3 shrink-0" />
                        <span>{item.isEstimateNote}</span>
                      </p>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {item.scenarios.map((sc) => (
                          <div
                            key={sc.scenario}
                            className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                          >
                            <p className="font-semibold text-[#0A1628]">{sc.scenario}</p>
                            <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F766E]">
                              ~{sc.projectedCoverageDays}d est. coverage
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">{sc.outcome}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )
      )}
    </div>
  );
};
