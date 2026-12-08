import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  PackageCheck,
  RefreshCw,
  Send,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  cancelTransfer,
  destinationApproveTransfer,
  dispatchTransfer,
  fetchTransfers,
  receiveTransfer,
  rejectTransfer,
  sourceApproveTransfer,
} from '../../services/transfersSettingsService';
import type { TransferRequestItem, TransferStatus } from '../../types/transfersSettings';

const STATUS_LABELS: Record<TransferStatus, string> = {
  suggested: 'Waiting for Sending Facility',
  awaiting_approval: 'Waiting for Receiving Facility',
  approved: 'Approved & Ready to Send',
  dispatched: 'On the Way',
  received: 'Delivered',
  completed: 'Completed',
  rejected: 'Declined',
  cancelled: 'Cancelled',
};

const STATUS_BADGES: Record<TransferStatus, string> = {
  suggested: 'bg-amber-50 text-amber-800 border-amber-200',
  awaiting_approval: 'bg-sky-50 text-sky-800 border-sky-200',
  approved: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  dispatched: 'bg-purple-50 text-purple-800 border-purple-200',
  received: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const TransferRequestsPage: React.FC = () => {
  const { token } = useFacilitySession();

  const [items, setItems] = useState<TransferRequestItem[]>([]);
  const [direction, setDirection] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<Record<number, boolean>>({});

  // Receive modal state
  const [receiveTarget, setReceiveTarget] = useState<TransferRequestItem | null>(null);
  const [receivedQty, setReceivedQty] = useState<string>('');
  const [discrepancyNotes, setDiscrepancyNotes] = useState<string>('');

  // Source approve quantity modal state
  const [approveTarget, setApproveTarget] = useState<TransferRequestItem | null>(null);
  const [approvedQty, setApprovedQty] = useState<string>('');
  const [approveRemarks, setApproveRemarks] = useState<string>('');

  const loadTransfers = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const res = await fetchTransfers(token, { direction, status: statusFilter });
    if (!res.ok || !res.data) {
      setError(res.message || 'Unable to load transfer requests.');
      setIsLoading(false);
      return;
    }

    setItems(res.data.items || []);
    setIsLoading(false);
  }, [token, direction, statusFilter]);

  useEffect(() => {
    void loadTransfers();
  }, [loadTransfers]);

  const summary = useMemo(() => {
    let active = 0;
    let awaitingMyAction = 0;
    let inTransit = 0;
    let completed = 0;

    for (const item of items) {
      if (['suggested', 'awaiting_approval', 'approved', 'dispatched'].includes(item.status)) {
        active += 1;
      }
      if (item.status === 'dispatched') {
        inTransit += 1;
      }
      if (item.status === 'completed' || item.status === 'received') {
        completed += 1;
      }
      if (
        (item.status === 'suggested' && item.isSource) ||
        (item.status === 'awaiting_approval' && item.isDestination) ||
        (item.status === 'approved' && item.isSource) ||
        (item.status === 'dispatched' && item.isDestination)
      ) {
        awaitingMyAction += 1;
      }
    }

    return { active, awaitingMyAction, inTransit, completed };
  }, [items]);

  const runAction = async (
    id: number,
    fn: () => Promise<{ ok: boolean; message: string }>,
  ) => {
    setBusyId(id);
    setError(null);
    setStatusMsg(null);

    const res = await fn();
    setBusyId(null);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setStatusMsg(res.message);
    await loadTransfers();
  };

  const handleOpenApprove = (item: TransferRequestItem) => {
    setApproveTarget(item);
    setApprovedQty(String(item.quantityApproved ?? item.quantityRequested));
    setApproveRemarks('');
  };

  const handleConfirmSourceApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !approveTarget) return;
    const qtyNum = Number(approvedQty);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setError('Approved quantity must be a positive whole number.');
      return;
    }
    const targetId = approveTarget.id;
    setApproveTarget(null);
    await runAction(targetId, () =>
      sourceApproveTransfer(token, targetId, {
        quantityApproved: qtyNum,
        remarks: approveRemarks.trim() || undefined,
      }),
    );
  };

  const handleOpenReceive = (item: TransferRequestItem) => {
    setReceiveTarget(item);
    const expected = item.quantityDispatched ?? item.quantityApproved ?? item.quantityRequested;
    setReceivedQty(String(expected));
    setDiscrepancyNotes('');
  };

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !receiveTarget) return;
    const qtyNum = Number(receivedQty);
    if (!Number.isInteger(qtyNum) || qtyNum < 0) {
      setError('Received quantity must be zero or a positive whole number.');
      return;
    }
    const targetId = receiveTarget.id;
    setReceiveTarget(null);
    await runAction(targetId, () =>
      receiveTransfer(token, targetId, {
        actualReceivedQuantity: qtyNum,
        discrepancyNotes: discrepancyNotes.trim() || undefined,
      }),
    );
  };

  const toggleHistory = (id: number) => {
    setExpandedHistory((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Transfer Requests</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage medicine transfers between facilities — approve requests, send stock, and confirm deliveries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/app/redistribution"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeftRight className="h-4 w-4 text-teal-600" />
            New Transfer
          </Link>
          <button
            type="button"
            onClick={() => void loadTransfers()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Active Transfers</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{summary.active}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
          <p className="text-xs font-medium text-amber-800">Awaiting Your Action</p>
          <p className="mt-1 text-2xl font-bold text-amber-900">{summary.awaitingMyAction}</p>
        </div>
        <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4">
          <p className="text-xs font-medium text-purple-800">On the Way</p>
          <p className="mt-1 text-2xl font-bold text-purple-900">{summary.inTransit}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-xs font-medium text-emerald-800">Completed</p>
          <p className="mt-1 text-2xl font-bold text-emerald-900">{summary.completed}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'incoming', 'outgoing'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => setDirection(dir)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                direction === dir
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {dir === 'all' ? 'All Transfers' : `${dir} Transfers`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="transfer-status-filter" className="text-xs font-medium text-slate-500">
            Status:
          </label>
          <select
            id="transfer-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="suggested">Waiting for Sending Facility</option>
            <option value="awaiting_approval">Waiting for Receiving Facility</option>
            <option value="approved">Approved &amp; Ready to Send</option>
            <option value="dispatched">On the Way</option>
            <option value="completed">Completed</option>
            <option value="rejected">Declined</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading transfer requests...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <ArrowLeftRight className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-800">No transfer requests found</h3>
          <p className="mt-1 text-xs text-slate-500">
            Start a medicine transfer from Surplus &amp; Redistribution or change your filters.
          </p>
          <Link
            to="/app/redistribution"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            Find Available Stock
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const isBusy = busyId === item.id;
            const showHistory = Boolean(expandedHistory[item.id]);
            const effectiveQty = item.quantityApproved ?? item.quantityRequested;

            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  {/* Left: Route & Medicine */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        Request #{item.id}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGES[item.status] || STATUS_BADGES.suggested
                        }`}
                      >
                        {STATUS_LABELS[item.status] || item.status}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          item.isSource
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-teal-50 text-teal-700'
                        }`}
                      >
                        {item.isSource ? 'Outgoing (Your Stock)' : 'Incoming (To You)'}
                      </span>
                      {item.stockReserved && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" />
                          Stock Held
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">{item.medicineName}</h3>
                      {item.medicineCode && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                          {item.medicineCode}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">{item.fromFacilityName}</span>
                      <span className="text-slate-400">({item.fromLocation})</span>
                      <ArrowRight className="h-3.5 w-3.5 text-teal-600" />
                      <span className="font-semibold text-slate-800">{item.toFacilityName}</span>
                      <span className="text-slate-400">({item.toLocation})</span>
                    </div>

                    <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-600">
                      <span>
                        Requested: <strong className="text-slate-900">{item.quantityRequested}</strong> {item.unit}
                      </span>
                      {item.quantityApproved !== null && (
                        <span>
                          Approved: <strong className="text-slate-900">{item.quantityApproved}</strong> {item.unit}
                        </span>
                      )}
                      {item.quantityDispatched !== null && (
                        <span>
                          Dispatched: <strong className="text-slate-900">{item.quantityDispatched}</strong> {item.unit}
                        </span>
                      )}
                      {item.quantityReceived !== null && (
                        <span>
                          Received: <strong className="text-emerald-700">{item.quantityReceived}</strong> {item.unit}
                        </span>
                      )}
                      {item.batchNumber && (
                        <span>
                          Batch: <strong className="font-mono text-slate-800">{item.batchNumber}</strong>
                        </span>
                      )}
                      {item.expiryDate && (
                        <span>
                          Expiry: <strong className="text-slate-800">{item.expiryDate}</strong>
                        </span>
                      )}
                    </div>

                    {item.reason && (
                      <p className="text-xs text-slate-500">
                        <span className="font-medium text-slate-700">Reason:</span> {item.reason}
                      </p>
                    )}

                    {item.discrepancyNotes && (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                        <strong>Discrepancy Note:</strong> {item.discrepancyNotes}
                      </p>
                    )}
                  </div>

                  {/* Right: Workflow Actions */}
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    {item.status === 'suggested' && item.isSource && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOpenApprove(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Transfer
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(item.id, () =>
                              rejectTransfer(token!, item.id, { remarks: 'Declined by sending facility' }),
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Decline
                        </button>
                      </>
                    )}

                    {item.status === 'suggested' && item.isDestination && !item.isSource && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(item.id, () =>
                            cancelTransfer(token!, item.id, { remarks: 'Cancelled by requesting facility' }),
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    )}

                    {item.status === 'awaiting_approval' && item.isDestination && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(item.id, () =>
                              destinationApproveTransfer(token!, item.id, {
                                remarks: `Destination confirmed receipt plan for ${effectiveQty} ${item.unit}`,
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Approve &amp; Hold Stock
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(item.id, () =>
                              rejectTransfer(token!, item.id, { remarks: 'Declined by receiving facility' }),
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Decline
                        </button>
                      </>
                    )}

                    {item.status === 'awaiting_approval' && item.isSource && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(item.id, () =>
                            cancelTransfer(token!, item.id, { remarks: 'Cancelled by source facility' }),
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Transfer
                      </button>
                    )}

                    {item.status === 'approved' && item.isSource && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(item.id, () =>
                              dispatchTransfer(token!, item.id, { remarks: 'Stock dispatched from source' }),
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          Mark as Sent
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(item.id, () =>
                              cancelTransfer(token!, item.id, {
                                remarks: 'Cancelled before sending; stock returned',
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel &amp; Return Stock
                        </button>
                      </>
                    )}

                    {item.status === 'dispatched' && item.isDestination && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleOpenReceive(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <PackageCheck className="h-3.5 w-3.5" />
                        Confirm Delivery
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleHistory(item.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Activity History ({item.history.length})
                      {showHistory ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expandable Audit Trail */}
                {showHistory && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    {item.history.length === 0 ? (
                      <p className="text-xs text-slate-400">No approval events recorded yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {item.history.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-white px-2 py-0.5 font-semibold uppercase text-slate-700 border border-slate-200">
                                {ev.decision.replace(/_/g, ' ')}
                              </span>
                              <span className="font-medium text-slate-800">{ev.actorName}</span>
                              {ev.remarks && <span className="text-slate-500">— {ev.remarks}</span>}
                            </div>
                            <span className="text-slate-400">
                              {new Date(ev.decidedAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Source Approve Modal */}
      {approveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setApproveTarget(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleConfirmSourceApprove}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center gap-2">
              <Send className="h-5 w-5 text-teal-600" />
              <h2 className="text-lg font-bold text-slate-900">Approve Transfer</h2>
            </div>
            <p className="text-xs text-slate-500">
              Confirm the quantity of <strong>{approveTarget.medicineName}</strong> to send to{' '}
              <strong>{approveTarget.toFacilityName}</strong>.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Approved Quantity ({approveTarget.unit})
              </label>
              <input
                type="number"
                min={1}
                required
                value={approvedQty}
                onChange={(e) => setApprovedQty(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Remarks (optional)</label>
              <input
                type="text"
                value={approveRemarks}
                onChange={(e) => setApproveRemarks(e.target.value)}
                placeholder="e.g. Batch inspected and ready for transfer"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Confirm Approval
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Receipt Modal */}
      {receiveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setReceiveTarget(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <form
            onSubmit={handleConfirmReceive}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center gap-2">
              <PackageCheck className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">Confirm Delivery</h2>
            </div>
            <p className="text-xs text-slate-500">
              Sent quantity for <strong>{receiveTarget.medicineName}</strong>:{' '}
              <strong>
                {receiveTarget.quantityDispatched ??
                  receiveTarget.quantityApproved ??
                  receiveTarget.quantityRequested}{' '}
                {receiveTarget.unit}
              </strong>
              . If fewer units arrived, enter the actual amount received and add a note.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Actual Received Quantity ({receiveTarget.unit})
              </label>
              <input
                type="number"
                min={0}
                required
                value={receivedQty}
                onChange={(e) => setReceivedQty(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Discrepancy / Inspection Notes
              </label>
              <textarea
                rows={3}
                value={discrepancyNotes}
                onChange={(e) => setDiscrepancyNotes(e.target.value)}
                placeholder="Note damaged units, cold-chain check, or partial delivery reason..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReceiveTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Confirm &amp; Add to Stock
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
