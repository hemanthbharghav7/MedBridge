import React, { useCallback, useEffect, useState } from 'react';
import {
  TrendingUp,
  Search,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  PlusCircle,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  fetchDemandForecasts,
  recordDailyConsumption,
} from '../../services/expiryForecastService';
import type {
  ForecastChartPoint,
  ForecastMedicineItem,
  ForecastSummary,
} from '../../types/expiryForecast';

const RISK_BADGE: Record<string, { label: string; classes: string }> = {
  critical: { label: 'Critical Risk', classes: 'bg-red-50 text-red-700 border-red-200' },
  high: { label: 'High Risk', classes: 'bg-amber-50 text-amber-800 border-amber-200' },
  moderate: { label: 'Moderate Risk', classes: 'bg-blue-50 text-[#0A1628] border-blue-200' },
  low: { label: 'Low Risk', classes: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]' },
  low_stock_no_trend: {
    label: 'Low Stock (No Trend)',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  insufficient_data: {
    label: 'Insufficient History',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const DemandForecastingPage: React.FC = () => {
  const { token } = useFacilitySession();

  const [horizon, setHorizon] = useState<7 | 30 | 90>(30);
  const [search, setSearch] = useState('');
  const [summary, setSummary] = useState<ForecastSummary>({
    medicinesTracked: 0,
    withSufficientData: 0,
    insufficientDataCount: 0,
    atRiskCount: 0,
  });
  const [chartSeries, setChartSeries] = useState<ForecastChartPoint[]>([]);
  const [items, setItems] = useState<ForecastMedicineItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Manual Daily Consumption Form
  const [selectedMedicineId, setSelectedMedicineId] = useState('');
  const [consumedQty, setConsumedQty] = useState('');
  const [consumptionDate, setConsumptionDate] = useState(getTodayIso());
  const [remarks, setRemarks] = useState('');
  const [formMsg, setFormMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [isRecording, setIsRecording] = useState(false);

  const loadForecasts = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const res = await fetchDemandForecasts(token, { horizon, search });
    setIsLoading(false);

    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }

    setSummary(res.data.summary);
    setChartSeries(res.data.chartSeries);
    setItems(res.data.items);
    if (!selectedMedicineId && res.data.items.length > 0) {
      setSelectedMedicineId(String(res.data.items[0].medicineId));
    }
  }, [token, horizon, search, selectedMedicineId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadForecasts();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadForecasts]);

  const handleRecordConsumption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setFormMsg(null);

    if (!selectedMedicineId) {
      setFormMsg({ type: 'error', text: 'Select a medicine first.' });
      return;
    }

    const qtyNum = Number(consumedQty);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setFormMsg({ type: 'error', text: 'Consumed quantity must be a positive whole number.' });
      return;
    }

    setIsRecording(true);
    const res = await recordDailyConsumption(token, {
      medicineId: Number(selectedMedicineId),
      quantity: qtyNum,
      consumptionDate,
      remarks: remarks.trim() || undefined,
    });
    setIsRecording(false);

    if (!res.ok) {
      setFormMsg({ type: 'error', text: res.message });
      return;
    }

    setFormMsg({ type: 'success', text: res.message });
    setConsumedQty('');
    setRemarks('');
    loadForecasts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">
            Demand Forecasting
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare actual historical consumption against 7-day, 30-day, and 90-day estimated
            demand.
          </p>
        </div>

        {/* Horizon Selector */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {([7, 30, 90] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  horizon === h
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-600 hover:text-[#0A1628]'
                }`}
              >
                {h}-Day Forecast
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadForecasts}
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
            aria-label="Refresh forecasts"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Medicines Tracked</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0A1628]">
            {summary.medicinesTracked}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Sufficient History (3d+)</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#0F766E]">
            {summary.withSufficientData}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Insufficient History</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-700">
            {summary.insufficientDataCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Critical / High Risk</p>
          <p className="mt-1 font-display text-2xl font-bold text-red-700">
            {summary.atRiskCount}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Actual vs Predicted Demand Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A1628]">
                Actual Consumption vs. Predicted Demand
              </h2>
              <p className="text-xs text-slate-500">
                Solid bars show recorded consumption; dashed line shows estimated daily demand
                when sufficient data exists.
              </p>
            </div>
          </div>

          {chartSeries.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <TrendingUp className="h-9 w-9 text-slate-300" />
              <p className="mt-2 text-xs font-semibold text-[#0A1628]">
                No consumption history logged yet
              </p>
              <p className="mt-1 max-w-xs text-[11px] text-slate-500">
                Record daily medicine usage on the right to start building verified demand trends.
              </p>
            </div>
          ) : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="actualConsumed"
                    name="Actual Consumed"
                    fill="#0A1628"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="predictedDailyDemand"
                    name="Predicted Daily Demand (Est.)"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Manual Daily Consumption Form */}
        <form
          onSubmit={handleRecordConsumption}
          className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-5"
          noValidate
        >
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
              <PlusCircle className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-[#0A1628]">
                Record Daily Consumption
              </h2>
              <p className="text-xs text-slate-500">
                Deducts usable stock via FEFO and logs a transaction.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="cons-med" className="block text-xs font-semibold text-[#0A1628]">
              Medicine *
            </label>
            <select
              id="cons-med"
              value={selectedMedicineId}
              onChange={(e) => setSelectedMedicineId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
            >
              {items.length === 0 ? (
                <option value="">No inventory medicines available</option>
              ) : (
                items.map((m) => (
                  <option key={m.medicineId} value={m.medicineId}>
                    {m.medicineName} ({m.currentStock} {m.unit} usable)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cons-qty" className="block text-xs font-semibold text-[#0A1628]">
                Consumed Quantity *
              </label>
              <input
                id="cons-qty"
                type="number"
                min={1}
                step={1}
                value={consumedQty}
                onChange={(e) => setConsumedQty(e.target.value)}
                placeholder="e.g. 15"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cons-date" className="block text-xs font-semibold text-[#0A1628]">
                Consumption Date *
              </label>
              <input
                id="cons-date"
                type="date"
                max={getTodayIso()}
                value={consumptionDate}
                onChange={(e) => setConsumptionDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cons-remarks" className="block text-xs font-semibold text-[#0A1628]">
              Remarks <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="cons-remarks"
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. OPD daily dispensing"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          {formMsg && (
            <div
              className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                formMsg.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#115E59]'
              }`}
            >
              {formMsg.type === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
              )}
              <span>{formMsg.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isRecording || items.length === 0}
            className="w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
          >
            {isRecording ? 'Recording...' : 'Record Daily Consumption'}
          </button>
        </form>
      </div>

      {/* Forecast Table */}
      <div className="space-y-3">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="font-display text-base font-semibold text-[#0A1628]">
            Medicine-Wise Demand Forecast ({horizon}-Day Horizon)
          </h2>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter medicine..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-[#0A1628] focus:border-[#0F766E] focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          {items.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-500">
              No medicines in facility inventory yet. Add medicine stock first to track
              consumption and demand forecasts.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Medicine</th>
                    <th className="px-4 py-3 font-semibold">Current Stock</th>
                    <th className="px-4 py-3 font-semibold">Actual (30d)</th>
                    <th className="px-4 py-3 font-semibold">Predicted ({horizon}d Est.)</th>
                    <th className="px-4 py-3 font-semibold">Safety / Lead Time</th>
                    <th className="px-4 py-3 font-semibold">Expected Req.</th>
                    <th className="px-4 py-3 font-semibold">Stockout Risk &amp; Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const risk = RISK_BADGE[item.stockoutRisk] || RISK_BADGE.insufficient_data;
                    return (
                      <tr key={item.medicineId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5 font-semibold text-[#0A1628]">
                          {item.medicineName}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-[#0A1628]">
                          {item.currentStock} {item.unit}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          <span className="font-semibold">{item.actualConsumed30d}</span> {item.unit}
                          <p className="text-[11px] text-slate-400">
                            {item.activeConsumptionDays} day(s) logged
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          {item.hasSufficientHistory && item.forecastedForHorizon !== null ? (
                            <div>
                              <span className="font-semibold text-[#0F766E]">
                                ~{item.forecastedForHorizon} {item.unit}
                              </span>
                              <p className="text-[11px] text-slate-500">
                                ({item.avgDailyConsumption}/day avg)
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Not enough data</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {item.safetyStock} {item.unit} · {item.leadTimeDays}d lead
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-[#0A1628]">
                          {item.expectedStockRequirement > 0
                            ? `${item.expectedStockRequirement} ${item.unit}`
                            : 'Covered'}
                        </td>
                        <td className="max-w-xs px-4 py-3.5">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${risk.classes}`}
                          >
                            {risk.label}
                          </span>
                          {item.limitationNote ? (
                            <p className="mt-1 flex items-start gap-1 text-[11px] text-slate-500">
                              <Info className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                              <span>{item.limitationNote}</span>
                            </p>
                          ) : item.estimatedDaysRemaining !== null ? (
                            <p className="mt-1 text-[11px] text-slate-600">
                              Est. coverage: ~{item.estimatedDaysRemaining} day(s)
                            </p>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
