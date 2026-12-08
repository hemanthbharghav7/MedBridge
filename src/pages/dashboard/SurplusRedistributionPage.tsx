import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Send,
  Clock,
  MapPin,
  Plus,
  Trash2,
  PackagePlus,
} from 'lucide-react';
import { useFacilitySession } from '../../context/FacilitySessionContext';
import {
  cancelSurplusListing,
  fetchRedistributionRecommendations,
  fetchSurplusBoard,
  postSurplusListing,
  proposeRedistributionTransfer,
  requestSurplusStock,
} from '../../services/networkRedistributionService';
import type {
  FacilityShareableBatch,
  NearbyFacilityOption,
  RedistributionRecommendation,
  SurplusListingItem,
} from '../../types/networkRedistribution';

export const SurplusRedistributionPage: React.FC = () => {
  const { token, facility } = useFacilitySession();

  const [recommendations, setRecommendations] = useState<RedistributionRecommendation[]>([]);
  const [mySurplus, setMySurplus] = useState<SurplusListingItem[]>([]);
  const [networkSurplus, setNetworkSurplus] = useState<SurplusListingItem[]>([]);
  const [myBatches, setMyBatches] = useState<FacilityShareableBatch[]>([]);
  const [nearbyFacilities, setNearbyFacilities] = useState<NearbyFacilityOption[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [proposingId, setProposingId] = useState<string | null>(null);
  const [busySurplusId, setBusySurplusId] = useState<number | null>(null);

  // Post Surplus modal
  const [showPostModal, setShowPostModal] = useState(false);
  const [postBatchId, setPostBatchId] = useState<string>('');
  const [postQty, setPostQty] = useState<string>('');
  const [postNotes, setPostNotes] = useState<string>('');
  const [postingSurplus, setPostingSurplus] = useState(false);

  // Send Stock Directly modal
  const [showSendModal, setShowSendModal] = useState(false);
  const [sendFacilityId, setSendFacilityId] = useState<string>('');
  const [sendBatchId, setSendBatchId] = useState<string>('');
  const [sendQty, setSendQty] = useState<string>('');
  const [sendReason, setSendReason] = useState<string>('');
  const [sendingDirect, setSendingDirect] = useState(false);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);

    const [recRes, surplusRes] = await Promise.all([
      fetchRedistributionRecommendations(token),
      fetchSurplusBoard(token),
    ]);
    setIsLoading(false);

    if (!recRes.ok || !recRes.data) {
      setError(recRes.message);
      return;
    }
    setRecommendations(recRes.data.recommendations || []);

    if (surplusRes.ok && surplusRes.data) {
      setMySurplus(surplusRes.data.mySurplus || []);
      setNetworkSurplus(surplusRes.data.networkSurplus || []);
      setMyBatches(surplusRes.data.myBatches || []);
      setNearbyFacilities(surplusRes.data.nearbyFacilities || []);
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePropose = async (rec: RedistributionRecommendation) => {
    if (!token) return;
    setProposingId(rec.id);
    setError(null);
    setStatusMsg(null);

    const res = await proposeRedistributionTransfer(token, {
      sourceFacilityId: rec.sourceFacilityId,
      destinationFacilityId: rec.destinationFacilityId,
      medicineId: rec.medicineId,
      batchId: rec.batchId,
      quantity: rec.transferQuantity,
      reason: rec.reason,
    });
    setProposingId(null);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setStatusMsg(`${res.message} Go to Transfer Requests to approve and send it.`);
    await loadAll();
  };

  const openPostSurplusModal = () => {
    setError(null);
    if (myBatches.length > 0) {
      setPostBatchId(String(myBatches[0].batchId));
      setPostQty(String(Math.min(myBatches[0].quantity, Math.max(1, Math.floor(myBatches[0].quantity / 2) || myBatches[0].quantity))));
    } else {
      setPostBatchId('');
      setPostQty('');
    }
    setPostNotes('');
    setShowPostModal(true);
  };

  const handlePostSurplusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const batchId = Number(postBatchId);
    const qty = Number(postQty);
    if (!Number.isInteger(batchId) || batchId <= 0 || !Number.isInteger(qty) || qty <= 0) {
      setError('Please select a medicine batch and enter a valid quantity.');
      return;
    }

    setPostingSurplus(true);
    setError(null);
    setStatusMsg(null);
    const res = await postSurplusListing(token, {
      batchId,
      quantityAvailable: qty,
      notes: postNotes.trim() || undefined,
    });
    setPostingSurplus(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setShowPostModal(false);
    setStatusMsg(res.message);
    await loadAll();
  };

  const openSendDirectModal = () => {
    setError(null);
    if (nearbyFacilities.length > 0) {
      setSendFacilityId(String(nearbyFacilities[0].id));
    } else {
      setSendFacilityId('');
    }
    if (myBatches.length > 0) {
      setSendBatchId(String(myBatches[0].batchId));
      setSendQty(String(Math.min(10, myBatches[0].quantity)));
    } else {
      setSendBatchId('');
      setSendQty('');
    }
    setSendReason('');
    setShowSendModal(true);
  };

  const handleSendDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !facility?.id) return;
    const destId = Number(sendFacilityId);
    const batchId = Number(sendBatchId);
    const qty = Number(sendQty);
    const selectedBatch = myBatches.find((b) => b.batchId === batchId);

    if (!selectedBatch || !Number.isInteger(destId) || destId <= 0 || !Number.isInteger(qty) || qty <= 0) {
      setError('Please select a destination facility, batch, and valid quantity.');
      return;
    }

    setSendingDirect(true);
    setError(null);
    setStatusMsg(null);
    const res = await proposeRedistributionTransfer(token, {
      sourceFacilityId: Number(facility.id),
      destinationFacilityId: destId,
      medicineId: selectedBatch.medicineId,
      batchId: selectedBatch.batchId,
      quantity: qty,
      reason: sendReason.trim() || 'Direct surplus transfer offered by sending facility',
    });
    setSendingDirect(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setShowSendModal(false);
    setStatusMsg(`${res.message} Open Transfer Requests to approve and mark it as sent.`);
    await loadAll();
  };

  const handleCancelSurplus = async (id: number) => {
    if (!token) return;
    setBusySurplusId(id);
    setError(null);
    setStatusMsg(null);
    const res = await cancelSurplusListing(token, id);
    setBusySurplusId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setStatusMsg(res.message);
    await loadAll();
  };

  const handleRequestSurplus = async (item: SurplusListingItem) => {
    if (!token) return;
    setBusySurplusId(item.id);
    setError(null);
    setStatusMsg(null);
    const res = await requestSurplusStock(token, item.id, item.quantityAvailable);
    setBusySurplusId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setStatusMsg(`${res.message} Track progress in Transfer Requests.`);
    await loadAll();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-medium text-[#0A1628] sm:text-3xl">
            Surplus &amp; Sharing
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Post extra stock for nearby facilities, request surplus shared by others, or send medicines directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openPostSurplusModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <Plus className="h-3.5 w-3.5" />
            Post Surplus
          </button>
          <button
            type="button"
            onClick={openSendDirectModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1628] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#13233E]"
          >
            <Send className="h-3.5 w-3.5" />
            Send Stock Directly
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0A1628] hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#0F766E] ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-xs font-medium text-[#0F766E]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <Link to="/app/transfers" className="font-bold underline hover:text-[#115E59]">
            Open Transfer Requests
          </Link>
        </div>
      )}

      {/* Your Posted Surplus & Nearby Available Surplus */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Your Posted Surplus */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-[#0A1628]">Your Posted Surplus</h2>
              <p className="text-xs text-slate-500">
                Extra medicines you have offered to nearby facilities.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {mySurplus.length}
            </span>
          </div>

          {mySurplus.length === 0 ? (
            <div className="py-8 text-center">
              <PackagePlus className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-xs text-slate-500">
                You haven&apos;t posted any surplus stock yet. Click <strong>Post Surplus</strong> above to share extra medicines.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {mySurplus.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#0A1628]">
                        {item.medicineName}
                      </span>
                      {item.medicineCode && (
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 border border-slate-200">
                          {item.medicineCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      <strong>
                        {item.quantityAvailable} {item.unit}
                      </strong>{' '}
                      · Batch {item.batchNumber} · Expires {item.expiryDate} ({item.daysRemaining}d left)
                    </p>
                    {item.notes && <p className="text-[11px] text-slate-500">{item.notes}</p>}
                  </div>
                  <button
                    type="button"
                    disabled={busySurplusId === item.id}
                    onClick={() => void handleCancelSurplus(item.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Available Surplus Nearby */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-[#0A1628]">Available Surplus Nearby</h2>
              <p className="text-xs text-slate-500">
                Extra medicines shared by other facilities that you can request.
              </p>
            </div>
            <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-semibold text-[#0F766E]">
              {networkSurplus.length}
            </span>
          </div>

          {networkSurplus.length === 0 ? (
            <div className="py-8 text-center">
              <ArrowLeftRight className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-xs text-slate-500">
                No nearby facilities have posted surplus stock right now.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {networkSurplus.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#A7F3D0]/70 bg-[#ECFDF5]/40 p-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#0A1628]">
                        {item.medicineName}
                      </span>
                      <span className="text-xs font-medium text-[#0F766E]">
                        from {item.facilityName}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      <strong>
                        {item.quantityAvailable} {item.unit}
                      </strong>{' '}
                      · Expires {item.expiryDate} ({item.daysRemaining}d left)
                      {item.distanceKm !== null ? ` · ${item.distanceKm} km away` : ''}
                    </p>
                    {item.notes && <p className="text-[11px] text-slate-500">{item.notes}</p>}
                  </div>
                  <button
                    type="button"
                    disabled={busySurplusId === item.id}
                    onClick={() => void handleRequestSurplus(item)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Request Stock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Automatic Smart Matches */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-[#0A1628]">Smart Suggested Matches</h2>
          <p className="text-xs text-slate-500">
            Automatic matches between your extra/expiring stock and facilities with shortages.
          </p>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Checking nearby shortages and extra batches...
          </div>
        ) : recommendations.length === 0 ? (
          <div className="p-10 text-center">
            <ArrowLeftRight className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-[#0A1628]">
              No automatic matches right now
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Use <strong>Post Surplus</strong> above to offer extra medicines to anyone nearby, or <strong>Send Stock Directly</strong> to pick a facility yourself.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Direction &amp; Route</th>
                  <th className="px-4 py-3">Medicine &amp; Batch</th>
                  <th className="px-4 py-3">Quantity</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Distance</th>
                  <th className="px-4 py-3">Why Matched</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recommendations.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          rec.direction === 'outgoing_surplus'
                            ? 'bg-[#ECFDF5] text-[#0F766E]'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {rec.direction === 'outgoing_surplus'
                          ? 'You Can Share'
                          : 'You Need Stock'}
                      </span>
                      <p className="mt-1 text-xs font-semibold text-[#0A1628]">
                        {rec.sourceFacilityName} → {rec.destinationFacilityName}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#0A1628]">{rec.medicineName}</p>
                      <p className="font-mono text-[10px] text-[#0F766E]">
                        {rec.medicineCode} · Batch: {rec.batchNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#0F766E]">
                      {rec.transferQuantity} {rec.unit}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                      {rec.expiryDate}
                      <p className="font-sans text-[11px] text-slate-500">
                        {rec.daysRemaining}d left
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#0F766E]" />
                        {rec.distanceKm !== null ? `${rec.distanceKm} km` : 'N/A'}
                      </span>
                      {rec.estimatedTravelMinutes !== null && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Clock className="h-3 w-3" />~{rec.estimatedTravelMinutes} min
                        </p>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3.5 text-[11px] leading-snug text-slate-600">
                      <p>{rec.reason}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {rec.alreadyProposed ? (
                        <span className="rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E]">
                          Proposal Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={proposingId === rec.id}
                          onClick={() => handlePropose(rec)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1628] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#13233E] disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {proposingId === rec.id ? 'Proposing...' : 'Propose Transfer'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Post Surplus Modal */}
      {showPostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handlePostSurplusSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0A1628]">Post Surplus Medicine</h2>
            <p className="text-xs text-slate-500">
              List extra stock from your inventory so nearby facilities can see and request it.
            </p>

            {myBatches.length === 0 ? (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                You have no active non-expired batches available to share right now.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Medicine Batch
                  </label>
                  <select
                    value={postBatchId}
                    onChange={(e) => {
                      setPostBatchId(e.target.value);
                      const chosen = myBatches.find((b) => String(b.batchId) === e.target.value);
                      if (chosen) setPostQty(String(chosen.quantity));
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  >
                    {myBatches.map((b) => (
                      <option key={b.batchId} value={b.batchId}>
                        {b.medicineName} — Batch {b.batchNumber} ({b.quantity} {b.unit}, exp {b.expiryDate})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Quantity to Share
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={myBatches.find((b) => String(b.batchId) === postBatchId)?.quantity || undefined}
                    required
                    value={postQty}
                    onChange={(e) => setPostQty(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    value={postNotes}
                    onChange={(e) => setPostNotes(e.target.value)}
                    placeholder="e.g. Available for immediate pickup"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPostModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              {myBatches.length > 0 && (
                <button
                  type="submit"
                  disabled={postingSurplus}
                  className="rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
                >
                  {postingSurplus ? 'Posting...' : 'Post Surplus'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Send Stock Directly Modal */}
      {showSendModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSendDirectSubmit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0A1628]">Send Stock Directly</h2>
            <p className="text-xs text-slate-500">
              Choose a facility and a medicine batch to start a transfer request right away.
            </p>

            {nearbyFacilities.length === 0 || myBatches.length === 0 ? (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                {myBatches.length === 0
                  ? 'You have no active batches available to send.'
                  : 'No other active facilities found in the network yet.'}
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Send To Facility
                  </label>
                  <select
                    value={sendFacilityId}
                    onChange={(e) => setSendFacilityId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  >
                    {nearbyFacilities.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.facilityName} ({f.city}, {f.state}
                        {f.distanceKm !== null ? ` · ${f.distanceKm} km` : ''})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Medicine Batch
                  </label>
                  <select
                    value={sendBatchId}
                    onChange={(e) => setSendBatchId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  >
                    {myBatches.map((b) => (
                      <option key={b.batchId} value={b.batchId}>
                        {b.medicineName} — Batch {b.batchNumber} ({b.quantity} {b.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Quantity to Send
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={myBatches.find((b) => String(b.batchId) === sendBatchId)?.quantity || undefined}
                    required
                    value={sendQty}
                    onChange={(e) => setSendQty(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Reason / Note (optional)
                  </label>
                  <input
                    type="text"
                    value={sendReason}
                    onChange={(e) => setSendReason(e.target.value)}
                    placeholder="e.g. Sharing extra stock before expiry"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSendModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              {nearbyFacilities.length > 0 && myBatches.length > 0 && (
                <button
                  type="submit"
                  disabled={sendingDirect}
                  className="rounded-xl bg-[#0A1628] px-4 py-2 text-xs font-semibold text-white hover:bg-[#13233E] disabled:opacity-50"
                >
                  {sendingDirect ? 'Creating...' : 'Create Transfer Request'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
