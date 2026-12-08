import express from 'express';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';

const router = express.Router();
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

async function createNotification(conn, { facilityId, type, severity = 'info', title, message }) {
  await conn.query(
    `INSERT INTO notifications (facility_id, type, severity, title, message, is_read)
     VALUES (?, ?, ?, ?, ?, FALSE)`,
    [facilityId, type, severity, title.slice(0, 200), message],
  );
}

/**
 * GET /api/transfers
 * Lists transfers involving the authenticated facility (incoming or outgoing),
 * along with their approval & audit history.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const direction = typeof req.query?.direction === 'string' ? req.query.direction : 'all';
    const statusFilter = typeof req.query?.status === 'string' ? req.query.status : 'all';

    const [rows] = await pool.query(
      `SELECT
         tr.*,
         sf.facility_name AS from_facility_name,
         sf.city AS from_city,
         sf.state AS from_state,
         df.facility_name AS to_facility_name,
         df.city AS to_city,
         df.state AS to_state,
         m.medicine_code,
         m.medicine_name,
         m.unit,
         mb.batch_number,
         mb.expiry_date,
         u.full_name AS requested_by_name
       FROM transfer_requests tr
       INNER JOIN facilities sf ON sf.id = tr.from_facility_id
       INNER JOIN facilities df ON df.id = tr.to_facility_id
       INNER JOIN medicines m ON m.id = tr.medicine_id
       LEFT JOIN medicine_batches mb ON mb.id = tr.batch_id
       LEFT JOIN users u ON u.id = tr.requested_by
       WHERE tr.from_facility_id = ? OR tr.to_facility_id = ?
       ORDER BY tr.created_at DESC, tr.id DESC
       LIMIT 100`,
      [facilityId, facilityId],
    );

    const transferIds = rows.map((r) => Number(r.id));
    const approvalsByTransfer = new Map();

    if (transferIds.length > 0) {
      const [approvalRows] = await pool.query(
        `SELECT ta.id, ta.transfer_request_id, ta.decision, ta.remarks, ta.decided_at,
                u.full_name AS actor_name
         FROM transfer_approvals ta
         LEFT JOIN users u ON u.id = ta.approved_by
         WHERE ta.transfer_request_id IN (?)
         ORDER BY ta.decided_at ASC, ta.id ASC`,
        [transferIds],
      );

      for (const ap of approvalRows) {
        const tId = Number(ap.transfer_request_id);
        if (!approvalsByTransfer.has(tId)) approvalsByTransfer.set(tId, []);
        approvalsByTransfer.get(tId).push({
          id: Number(ap.id),
          decision: ap.decision,
          remarks: ap.remarks || null,
          actorName: ap.actor_name || 'Facility Manager',
          decidedAt: ap.decided_at,
        });
      }
    }

    let items = rows.map((r) => {
      const id = Number(r.id);
      const fromId = Number(r.from_facility_id);
      const toId = Number(r.to_facility_id);
      return {
        id,
        fromFacilityId: fromId,
        fromFacilityName: r.from_facility_name,
        fromLocation: `${r.from_city}, ${r.from_state}`,
        toFacilityId: toId,
        toFacilityName: r.to_facility_name,
        toLocation: `${r.to_city}, ${r.to_state}`,
        isSource: fromId === facilityId,
        isDestination: toId === facilityId,
        medicineId: Number(r.medicine_id),
        medicineCode: r.medicine_code || `MB-MED-${String(r.medicine_id).padStart(4, '0')}`,
        medicineName: r.medicine_name,
        unit: r.unit || 'units',
        batchId: r.batch_id ? Number(r.batch_id) : null,
        batchNumber: r.batch_number || null,
        expiryDate: r.expiry_date || null,
        quantityRequested: Number(r.quantity_requested),
        quantityApproved: r.quantity_approved !== null ? Number(r.quantity_approved) : null,
        quantityDispatched: r.quantity_dispatched !== null ? Number(r.quantity_dispatched) : null,
        quantityReceived: r.quantity_received !== null ? Number(r.quantity_received) : null,
        sourceApproved: Boolean(r.source_approved),
        destinationApproved: Boolean(r.destination_approved),
        stockReserved: Boolean(r.stock_reserved),
        urgency: r.urgency,
        status: r.status === 'pending' ? 'suggested' : r.status === 'in_transit' ? 'dispatched' : r.status,
        reason: r.reason || null,
        discrepancyNotes: r.discrepancy_notes || null,
        neededByDate: r.needed_by_date || null,
        requestedByName: r.requested_by_name || 'Facility Manager',
        dispatchedAt: r.dispatched_at || null,
        receivedAt: r.received_at || null,
        createdAt: r.created_at,
        history: approvalsByTransfer.get(id) || [],
      };
    });

    if (direction === 'outgoing') {
      items = items.filter((i) => i.isSource);
    } else if (direction === 'incoming') {
      items = items.filter((i) => i.isDestination);
    }

    if (statusFilter !== 'all') {
      items = items.filter((i) => i.status === statusFilter);
    }

    return res.status(200).json({ ok: true, items });
  }),
);

/**
 * Step 2: Source facility approves outgoing request -> awaiting_approval, notifies destination.
 */
router.post(
  '/:id/source-approve',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const remarks =
      typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 500) || null : null;

    await withTransaction(async (conn) => {
      const [[tr]] = await conn.query(
        `SELECT tr.*, m.medicine_name, sf.facility_name AS source_name
         FROM transfer_requests tr
         INNER JOIN medicines m ON m.id = tr.medicine_id
         INNER JOIN facilities sf ON sf.id = tr.from_facility_id
         WHERE tr.id = ? LIMIT 1 FOR UPDATE`,
        [id],
      );
      if (!tr) throw new AppError(404, 'NOT_FOUND', 'Transfer request not found.');
      if (Number(tr.from_facility_id) !== facilityId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the source facility can approve outgoing dispatch.');
      }
      if (!['suggested', 'pending'].includes(tr.status)) {
        throw new AppError(400, 'INVALID_STATE', `Transfer is already ${tr.status}.`);
      }

      const qtyApproved = Number(req.body?.quantityApproved || tr.quantity_requested);
      if (!Number.isInteger(qtyApproved) || qtyApproved <= 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Approved quantity must be positive.');
      }

      await conn.query(
        `UPDATE transfer_requests
         SET source_approved = TRUE, quantity_approved = ?, status = 'awaiting_approval'
         WHERE id = ?`,
        [qtyApproved, id],
      );

      await conn.query(
        `INSERT INTO transfer_approvals (transfer_request_id, approved_by, decision, remarks)
         VALUES (?, ?, 'source_approved', ?)`,
        [id, userId, remarks || `Source facility approved ${qtyApproved} units`],
      );

      await createNotification(conn, {
        facilityId: Number(tr.to_facility_id),
        type: 'transfer_request',
        severity: tr.urgency === 'critical' ? 'critical' : 'info',
        title: `Incoming Transfer Awaiting Your Approval (#TR-${id})`,
        message: `${tr.source_name} approved ${qtyApproved} units of ${tr.medicine_name}. Review and approve to reserve stock.`,
      });

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'TRANSFER_SOURCE_APPROVED',
        entityType: 'transfer_request',
        entityId: id,
        details: { qtyApproved, remarks },
        req,
      });
    });

    return res.status(200).json({ ok: true, message: 'Outgoing transfer approved; awaiting receiving facility approval.' });
  }),
);

/**
 * Steps 4 & 5: Receiving facility approves -> status 'approved' + reserves stock once on source batch.
 */
router.post(
  '/:id/destination-approve',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const remarks =
      typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 500) || null : null;

    await withTransaction(async (conn) => {
      const [[tr]] = await conn.query(
        `SELECT tr.*, m.medicine_name, df.facility_name AS dest_name
         FROM transfer_requests tr
         INNER JOIN medicines m ON m.id = tr.medicine_id
         INNER JOIN facilities df ON df.id = tr.to_facility_id
         WHERE tr.id = ? LIMIT 1 FOR UPDATE`,
        [id],
      );
      if (!tr) throw new AppError(404, 'NOT_FOUND', 'Transfer request not found.');
      if (Number(tr.to_facility_id) !== facilityId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the receiving facility can approve incoming receipt.');
      }
      if (tr.status !== 'awaiting_approval' || !tr.source_approved) {
        throw new AppError(400, 'INVALID_STATE', 'Source facility approval is required first.');
      }
      if (tr.stock_reserved) {
        throw new AppError(400, 'ALREADY_RESERVED', 'Stock is already reserved for this transfer.');
      }

      const qtyToReserve = Number(tr.quantity_approved || tr.quantity_requested);

      // Reserve stock from source batch (or earliest usable FEFO batch if batch_id is null)
      const [batchRows] = await conn.query(
        `SELECT id, batch_number, quantity
         FROM medicine_batches
         WHERE facility_id = ? AND medicine_id = ? AND expiry_date >= CURDATE() AND quantity > 0
         ${tr.batch_id ? 'AND id = ?' : ''}
         ORDER BY expiry_date ASC, id ASC
         LIMIT 1
         FOR UPDATE`,
        tr.batch_id
          ? [tr.from_facility_id, tr.medicine_id, tr.batch_id]
          : [tr.from_facility_id, tr.medicine_id],
      );

      const sourceBatch = batchRows[0];
      if (!sourceBatch || Number(sourceBatch.quantity) < qtyToReserve) {
        throw new AppError(
          400,
          'INSUFFICIENT_STOCK',
          'Source batch no longer has sufficient stock to reserve this transfer.',
        );
      }

      const nextSourceQty = Number(sourceBatch.quantity) - qtyToReserve;
      await conn.query('UPDATE medicine_batches SET quantity = ? WHERE id = ?', [
        nextSourceQty,
        sourceBatch.id,
      ]);

      await conn.query(
        `INSERT INTO stock_transactions
           (facility_id, medicine_id, batch_id, performed_by, transaction_type,
            quantity, balance_after, reference_id, reference_type, remarks)
         VALUES (?, ?, ?, ?, 'transfer_out', ?, ?, ?, 'transfer_reserved', ?)`,
        [
          tr.from_facility_id,
          tr.medicine_id,
          sourceBatch.id,
          userId,
          -qtyToReserve,
          nextSourceQty,
          id,
          `Reserved for Transfer #TR-${id} to ${tr.dest_name}`,
        ],
      );

      await conn.query(
        `UPDATE transfer_requests
         SET batch_id = ?, destination_approved = TRUE, stock_reserved = TRUE, status = 'approved'
         WHERE id = ?`,
        [sourceBatch.id, id],
      );

      await conn.query(
        `INSERT INTO transfer_approvals (transfer_request_id, approved_by, decision, remarks)
         VALUES (?, ?, 'destination_approved', ?)`,
        [id, userId, remarks || `Receiving facility approved & reserved ${qtyToReserve} units`],
      );

      await createNotification(conn, {
        facilityId: Number(tr.from_facility_id),
        type: 'transfer_update',
        severity: 'info',
        title: `Transfer #TR-${id} Approved & Stock Reserved`,
        message: `${tr.dest_name} approved ${qtyToReserve} units of ${tr.medicine_name}. Stock is reserved and ready for dispatch.`,
      });

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'TRANSFER_APPROVED_AND_RESERVED',
        entityType: 'transfer_request',
        entityId: id,
        details: { batchId: sourceBatch.id, qtyToReserve },
        req,
      });
    });

    return res.status(200).json({ ok: true, message: 'Transfer approved and stock reserved.' });
  }),
);

/**
 * Step 6: Source confirms dispatch -> status 'dispatched' (never double-deducts stock).
 */
router.post(
  '/:id/dispatch',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const remarks =
      typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 500) || null : null;

    await withTransaction(async (conn) => {
      const [[tr]] = await conn.query(
        `SELECT tr.*, m.medicine_name, sf.facility_name AS source_name
         FROM transfer_requests tr
         INNER JOIN medicines m ON m.id = tr.medicine_id
         INNER JOIN facilities sf ON sf.id = tr.from_facility_id
         WHERE tr.id = ? LIMIT 1 FOR UPDATE`,
        [id],
      );
      if (!tr) throw new AppError(404, 'NOT_FOUND', 'Transfer request not found.');
      if (Number(tr.from_facility_id) !== facilityId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the source facility can confirm dispatch.');
      }
      if (tr.status !== 'approved' || !tr.stock_reserved) {
        throw new AppError(400, 'INVALID_STATE', 'Transfer must be approved with reserved stock before dispatch.');
      }

      const qtyDispatched = Number(tr.quantity_approved || tr.quantity_requested);
      await conn.query(
        `UPDATE transfer_requests
         SET status = 'dispatched', quantity_dispatched = ?, dispatched_at = NOW()
         WHERE id = ?`,
        [qtyDispatched, id],
      );

      await conn.query(
        `INSERT INTO transfer_approvals (transfer_request_id, approved_by, decision, remarks)
         VALUES (?, ?, 'dispatched', ?)`,
        [id, userId, remarks || `Dispatched ${qtyDispatched} units`],
      );

      await createNotification(conn, {
        facilityId: Number(tr.to_facility_id),
        type: 'transfer_update',
        severity: 'info',
        title: `Transfer #TR-${id} Dispatched`,
        message: `${tr.source_name} dispatched ${qtyDispatched} units of ${tr.medicine_name}. Confirm receipt once delivered.`,
      });

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'TRANSFER_DISPATCHED',
        entityType: 'transfer_request',
        entityId: id,
        details: { qtyDispatched, remarks },
        req,
      });
    });

    return res.status(200).json({ ok: true, message: 'Transfer marked as dispatched.' });
  }),
);

/**
 * Steps 7–9: Receiving facility confirms receipt, reconciles partial receipts/discrepancies,
 * credits destination inventory, and completes the transfer.
 */
router.post(
  '/:id/receive',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    await withTransaction(async (conn) => {
      const [[tr]] = await conn.query(
        `SELECT tr.*, m.medicine_name, m.unit, mb.batch_number, mb.expiry_date,
                df.facility_name AS dest_name
         FROM transfer_requests tr
         INNER JOIN medicines m ON m.id = tr.medicine_id
         LEFT JOIN medicine_batches mb ON mb.id = tr.batch_id
         INNER JOIN facilities df ON df.id = tr.to_facility_id
         WHERE tr.id = ? LIMIT 1 FOR UPDATE`,
        [id],
      );
      if (!tr) throw new AppError(404, 'NOT_FOUND', 'Transfer request not found.');
      if (Number(tr.to_facility_id) !== facilityId) {
        throw new AppError(403, 'FORBIDDEN', 'Only the receiving facility can confirm receipt.');
      }
      if (!['dispatched', 'in_transit'].includes(tr.status)) {
        throw new AppError(400, 'INVALID_STATE', 'Transfer must be dispatched before confirming receipt.');
      }

      const maxExpected = Number(tr.quantity_dispatched || tr.quantity_approved || tr.quantity_requested);
      const actualReceived = Number(req.body?.actualReceivedQuantity ?? maxExpected);
      const discrepancyNotes =
        typeof req.body?.discrepancyNotes === 'string'
          ? req.body.discrepancyNotes.trim().slice(0, 500) || null
          : null;

      if (!Number.isInteger(actualReceived) || actualReceived < 0 || actualReceived > maxExpected) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `Received quantity must be between 0 and ${maxExpected}.`,
        );
      }
      if (actualReceived < maxExpected && !discrepancyNotes) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Provide discrepancy notes when received quantity is less than dispatched quantity.',
        );
      }

      const destBatchNum = tr.batch_number ? `TR-${id}-${tr.batch_number}`.slice(0, 100) : `TR-${id}-RCV`;
      const expiryDate = tr.expiry_date || new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);

      if (actualReceived > 0) {
        const [batchRes] = await conn.query(
          `INSERT INTO medicine_batches
             (facility_id, medicine_id, batch_number, quantity, initial_quantity, unit,
              supplier_name, expiry_date, received_at, status)
           VALUES (?, ?, ?, ?, ?, ?, 'Inter-Facility Transfer', ?, CURDATE(), 'active')`,
          [
            facilityId,
            tr.medicine_id,
            destBatchNum,
            actualReceived,
            actualReceived,
            tr.unit || 'units',
            expiryDate,
          ],
        );

        await conn.query(
          `INSERT INTO stock_transactions
             (facility_id, medicine_id, batch_id, performed_by, transaction_type,
              quantity, balance_after, reference_id, reference_type, remarks)
           VALUES (?, ?, ?, ?, 'transfer_in', ?, ?, ?, 'transfer_received', ?)`,
          [
            facilityId,
            tr.medicine_id,
            batchRes.insertId,
            userId,
            actualReceived,
            actualReceived,
            id,
            discrepancyNotes
              ? `Received ${actualReceived}/${maxExpected} (Discrepancy: ${discrepancyNotes})`
              : `Received Transfer #TR-${id}`,
          ],
        );
      }

      await conn.query(
        `UPDATE transfer_requests
         SET status = 'completed', quantity_received = ?, discrepancy_notes = ?, received_at = NOW()
         WHERE id = ?`,
        [actualReceived, discrepancyNotes, id],
      );

      await conn.query(
        `INSERT INTO transfer_approvals (transfer_request_id, approved_by, decision, remarks)
         VALUES (?, ?, 'completed', ?)`,
        [
          id,
          userId,
          discrepancyNotes
            ? `Completed with discrepancy: ${actualReceived}/${maxExpected} received (${discrepancyNotes})`
            : `Completed: ${actualReceived} units received`,
        ],
      );

      await createNotification(conn, {
        facilityId: Number(tr.from_facility_id),
        type: 'transfer_update',
        severity: actualReceived < maxExpected ? 'warning' : 'info',
        title: `Transfer #TR-${id} Completed`,
        message: `${tr.dest_name} confirmed receipt of ${actualReceived}/${maxExpected} units of ${tr.medicine_name}.`,
      });

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'TRANSFER_COMPLETED',
        entityType: 'transfer_request',
        entityId: id,
        details: { expected: maxExpected, actualReceived, discrepancyNotes },
        req,
      });
    });

    return res.status(200).json({ ok: true, message: 'Receipt confirmed and transfer completed.' });
  }),
);

/**
 * Reject or Cancel: releases reserved stock back to source batch if stock_reserved === TRUE.
 */
async function handleRejectOrCancel(req, res, targetStatus) {
  const id = Number(req.params.id);
  const facilityId = req.user.facilityId;
  const userId = req.user.userId;
  const remarks =
    typeof req.body?.remarks === 'string' ? req.body.remarks.trim().slice(0, 500) || null : null;

  await withTransaction(async (conn) => {
    const [[tr]] = await conn.query(
      `SELECT tr.*, m.medicine_name
       FROM transfer_requests tr
       INNER JOIN medicines m ON m.id = tr.medicine_id
       WHERE tr.id = ? LIMIT 1 FOR UPDATE`,
      [id],
    );
    if (!tr) throw new AppError(404, 'NOT_FOUND', 'Transfer request not found.');
    if (Number(tr.from_facility_id) !== facilityId && Number(tr.to_facility_id) !== facilityId) {
      throw new AppError(403, 'FORBIDDEN', 'You are not a party to this transfer.');
    }
    if (['completed', 'rejected', 'cancelled'].includes(tr.status)) {
      throw new AppError(400, 'INVALID_STATE', `Transfer is already ${tr.status}.`);
    }

    // Release reserved stock if already deducted
    if (tr.stock_reserved && tr.batch_id) {
      const qtyReserved = Number(tr.quantity_approved || tr.quantity_requested);
      const [[batch]] = await conn.query(
        'SELECT id, quantity FROM medicine_batches WHERE id = ? LIMIT 1 FOR UPDATE',
        [tr.batch_id],
      );
      if (batch) {
        const restoredQty = Number(batch.quantity) + qtyReserved;
        await conn.query('UPDATE medicine_batches SET quantity = ? WHERE id = ?', [
          restoredQty,
          batch.id,
        ]);
        await conn.query(
          `INSERT INTO stock_transactions
             (facility_id, medicine_id, batch_id, performed_by, transaction_type,
              quantity, balance_after, reference_id, reference_type, remarks)
           VALUES (?, ?, ?, ?, 'adjustment', ?, ?, ?, 'transfer_released', ?)`,
          [
            tr.from_facility_id,
            tr.medicine_id,
            batch.id,
            userId,
            qtyReserved,
            restoredQty,
            id,
            `Released reserved stock from ${targetStatus} Transfer #TR-${id}`,
          ],
        );
      }
    }

    await conn.query(
      `UPDATE transfer_requests SET status = ?, stock_reserved = FALSE WHERE id = ?`,
      [targetStatus, id],
    );

    await conn.query(
      `INSERT INTO transfer_approvals (transfer_request_id, approved_by, decision, remarks)
       VALUES (?, ?, ?, ?)`,
      [id, userId, targetStatus, remarks || `Transfer ${targetStatus}`],
    );

    const counterpartyId =
      Number(tr.from_facility_id) === facilityId
        ? Number(tr.to_facility_id)
        : Number(tr.from_facility_id);

    await createNotification(conn, {
      facilityId: counterpartyId,
      type: 'transfer_update',
      severity: 'warning',
      title: `Transfer #TR-${id} ${targetStatus === 'rejected' ? 'Rejected' : 'Cancelled'}`,
      message: `${tr.medicine_name} transfer was ${targetStatus}.${remarks ? ` Reason: ${remarks}` : ''}`,
    });

    await logAuditEvent(conn, {
      userId,
      facilityId,
      action: targetStatus === 'rejected' ? 'TRANSFER_REJECTED' : 'TRANSFER_CANCELLED',
      entityType: 'transfer_request',
      entityId: id,
      details: { releasedReservedStock: Boolean(tr.stock_reserved), remarks },
      req,
    });
  });

  return res.status(200).json({ ok: true, message: `Transfer ${targetStatus}.` });
}

router.post(
  '/:id/reject',
  asyncHandler((req, res) => handleRejectOrCancel(req, res, 'rejected')),
);

router.post(
  '/:id/cancel',
  asyncHandler((req, res) => handleRejectOrCancel(req, res, 'cancelled')),
);

export default router;
