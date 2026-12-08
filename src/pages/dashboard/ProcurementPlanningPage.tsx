import React, { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Send,
  XCircle,
  Plus,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  createProcurementProposal,
  fetchProcurementPlan,
  updateProcurementStatus,
} from '../../services/intelligenceProcurementService';
import type {
  ProcurementRecommendation,
  PurchaseOrderItem,
  SupplierOption,
} from '../../types/intelligenceProcurement';

const PRIORITY_BADGE: Record<string, string> = {
  critical: 'bg-red-50 text-red-700 border-red-200',
  high: 'bg-amber-50 text-amber-800 border-amber-200',
  moderate: 'bg-blue-50 text-[#0A1628] border-blue-200',
  covered: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
};

const PO_STATUS_BADGE: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600',
  pending: 'bg-amber-50 text-amber-800',
  approved: 'bg-blue-50 text-[#0A1628]',
  ordered: 'bg-[#ECFDF5] text-[#0F766E]',
  partially_received: 'bg-amber-50 text-amber-800',
  received: 'bg-[#ECFDF5] text-[#0F766E]',
  cancelled: 'bg-red-50 text-red-700',
};

export const ProcurementPlanningPage: React.FC = () => {
  const { token } = useFacilitySession();

  const [recommendations, setRecommendations] = useState<ProcurementRecommendation[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadProcurement = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const res = await fetchProcurementPlan(token);
    setIsLoading(false);

    if (!res.ok || !res.data) {
      setError(res.message);
      return;
    }

    setRecommendations(res.data.recommendations);
    setPurchaseOrders(res.data.purchaseOrders);
    setSuppliers(res.data.suppliers);
  }, [token]);

  useEffect(() => {
    loadProcurement();
  }, [loadProcurement]);

  const handleCreateProposal = async (rec: ProcurementRecommendation) => {
    if (!token) return;
    setError(null);
    setStatusMsg(null);
    setBusyId(rec.medicineId);

    const res = await createProcurementProposal(token, {
      medicineId: rec.medicineId,
      quantityOrdered: rec.recommendedProcurementQuantity,
      supplierId: suppliers[0]?.id ?? null,
      notes: `Generated from Reorder Point (${rec.reorderPoint} ${rec.unit})`,
    });
    setBusyId(null);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setStatusMsg(res.message);
    loadProcurement();
  };

  const handleAdvanceStatus = async (
    po: PurchaseOrderItem,
    nextStatus: 'approved' | 'ordered' | 'cancelled',
  ) => {
    if (!token) return;
    setError(null);
    setStatusMsg(null);
    setBusyId(po.id);

    const res = await updateProcurementStatus(token, po.id, nextStatus);
    setBusyId(null);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setStatusMsg(res.message);
    loadProcurement();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">
            Procurement Planning
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Reorder Point &amp; procurement quantity calculations with internal approval and
            supplier submission tracking.
          </p>
        </div>

        <button
          type="button"
          onClick={loadProcurement}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A1628] hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Recalculate
        </button>
      </div>

      {/* Formula Reference Strip */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-xs text-slate-600">
        <span className="font-semibold text-[#0A1628]">Calculation Basis:</span>{' '}
        <span className="font-mono text-[#0F766E]">
          Reorder Point = Expected Demand During Lead Time + Safety Stock
        </span>{' '}
        ·{' '}
        <span className="font-mono text-[#0F766E]">
          Recommended Qty = Forecasted Demand + Safety Stock − Usable Stock − Confirmed Incoming Stock
        </span>
      </div>

      {statusMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#115E59]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
          <span>{statusMsg}</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Recommendations Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-[#0A1628]">
            Procurement Recommendations
          </h2>
        </div>

        {recommendations.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No facility medicines found yet. Add medicine inventory to generate procurement
            recommendations.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Medicine</th>
                  <th className="px-4 py-3 font-semibold">Usable Stock</th>
                  <th className="px-4 py-3 font-semibold">Forecast (30d)</th>
                  <th className="px-4 py-3 font-semibold">Incoming</th>
                  <th className="px-4 py-3 font-semibold">Safety / Reorder Pt</th>
                  <th className="px-4 py-3 font-semibold">Recommended Qty</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recommendations.map((rec) => (
                  <tr key={rec.medicineId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#0A1628]">{rec.medicineName}</p>
                      <span className="font-mono text-[10px] text-[#0F766E]">
                        {rec.medicineCode}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-medium">
                      {rec.usableStock} {rec.unit}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {rec.hasForecastTrend
                        ? `${rec.forecastedDemand30d} ${rec.unit}`
                        : '0 (no trend yet)'}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {rec.incomingStock} {rec.unit}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {rec.safetyStock} / <strong>{rec.reorderPoint}</strong> ({rec.leadTimeDays}d)
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#0A1628]">
                      {rec.recommendedProcurementQuantity > 0
                        ? `${rec.recommendedProcurementQuantity} ${rec.unit}`
                        : '0 (Covered)'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                          PRIORITY_BADGE[rec.priority] || PRIORITY_BADGE.covered
                        }`}
                      >
                        {rec.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {rec.recommendedProcurementQuantity > 0 ? (
                        <button
                          type="button"
                          disabled={busyId === rec.medicineId}
                          onClick={() => handleCreateProposal(rec)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Create Proposal
                        </button>
                      ) : rec.alreadyCoveredByIncoming ? (
                        <span className="text-[11px] font-medium text-[#0F766E]">
                          Covered by open order
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Adequate</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Procurement Proposals & Status Tracking */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
          <ClipboardList className="h-4 w-4 text-[#0F766E]" />
          <h2 className="font-display text-base font-semibold text-[#0A1628]">
            Procurement Proposals &amp; Supplier Submissions ({purchaseOrders.length})
          </h2>
        </div>

        {purchaseOrders.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No procurement proposals created yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order #</th>
                  <th className="px-4 py-3 font-semibold">Medicine</th>
                  <th className="px-4 py-3 font-semibold">Qty Ordered</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0A1628]">
                      {po.orderNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0A1628]">{po.medicineName}</p>
                      <span className="font-mono text-[10px] text-[#0F766E]">
                        {po.medicineCode}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {po.quantityOrdered} {po.unit}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{po.supplierName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                          PO_STATUS_BADGE[po.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {po.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {po.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busyId === po.id}
                            onClick={() => handleAdvanceStatus(po, 'approved')}
                            className="rounded-md bg-[#0A1628] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#13233E]"
                          >
                            Approve Internally
                          </button>
                        )}
                        {po.status === 'approved' && (
                          <button
                            type="button"
                            disabled={busyId === po.id}
                            onClick={() => handleAdvanceStatus(po, 'ordered')}
                            className="inline-flex items-center gap-1 rounded-md bg-[#0F766E] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#115E59]"
                          >
                            <Send className="h-3 w-3" />
                            Mark Submitted
                          </button>
                        )}
                        {(po.status === 'pending' || po.status === 'approved') && (
                          <button
                            type="button"
                            disabled={busyId === po.id}
                            onClick={() => handleAdvanceStatus(po, 'cancelled')}
                            className="rounded-md border border-red-200 p-1 text-red-600 hover:bg-red-50"
                            title="Cancel proposal"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {po.status !== 'pending' && po.status !== 'approved' && (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
