import express from 'express';
import pool from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

function parseUserPrefsJson(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

async function buildFacilityNotifications(facilityId, userId) {
  const [
    [storedRows],
    [lowStockRows],
    [expiryRows],
    [pendingTransferRows],
    [pendingPoRows],
    [[userRow]],
  ] = await Promise.all([
    pool.query(
      `SELECT id, type, severity, title, message, is_read, read_at, created_at
       FROM notifications
       WHERE facility_id = ?
       ORDER BY is_read ASC, created_at DESC
       LIMIT 50`,
      [facilityId],
    ),
    pool.query(
      `SELECT m.medicine_name, SUM(CASE WHEN mb.expiry_date >= CURDATE() THEN mb.quantity ELSE 0 END) AS usable_qty,
              MIN(mb.min_threshold) AS min_threshold
       FROM medicine_batches mb
       INNER JOIN medicines m ON m.id = mb.medicine_id
       WHERE mb.facility_id = ?
       GROUP BY m.id, m.medicine_name
       HAVING usable_qty <= min_threshold`,
      [facilityId],
    ),
    pool.query(
      `SELECT m.medicine_name, mb.batch_number, mb.expiry_date,
              DATEDIFF(mb.expiry_date, CURDATE()) AS days_left
       FROM medicine_batches mb
       INNER JOIN medicines m ON m.id = mb.medicine_id
       WHERE mb.facility_id = ? AND mb.quantity > 0 AND DATEDIFF(mb.expiry_date, CURDATE()) <= 30
       ORDER BY mb.expiry_date ASC
       LIMIT 10`,
      [facilityId],
    ),
    pool.query(
      `SELECT id, status FROM transfer_requests
       WHERE (from_facility_id = ? OR to_facility_id = ?)
         AND status IN ('suggested', 'awaiting_approval', 'approved', 'dispatched', 'pending')`,
      [facilityId, facilityId],
    ),
    pool.query(
      `SELECT COUNT(*) AS count FROM purchase_orders WHERE facility_id = ? AND status = 'pending'`,
      [facilityId],
    ),
    pool.query(
      `SELECT notification_prefs_json FROM users WHERE id = ? LIMIT 1`,
      [userId],
    ),
  ]);

  const prefs = parseUserPrefsJson(userRow?.notification_prefs_json);
  const acknowledgedAlerts =
    prefs.acknowledgedAlerts && typeof prefs.acknowledgedAlerts === 'object'
      ? prefs.acknowledgedAlerts
      : {};

  const storedNotifications = storedRows.map((n) => ({
    id: `db-${n.id}`,
    dbId: Number(n.id),
    type: n.type,
    severity: n.severity,
    title: n.title,
    message: n.message,
    isRead: Boolean(n.is_read),
    readAt: n.read_at || null,
    createdAt: n.created_at,
    isSystemLive: false,
  }));

  const liveAlerts = [];
  for (const ls of lowStockRows) {
    const qty = Number(ls.usable_qty || 0);
    const min = Number(ls.min_threshold || 20);
    const alertId = `live-low-${ls.medicine_name}`;
    const ackAt = acknowledgedAlerts[alertId] || null;
    liveAlerts.push({
      id: alertId,
      dbId: null,
      type: 'low_stock',
      severity: qty <= Math.ceil(min * 0.5) ? 'critical' : 'warning',
      title: qty === 0 ? `Out of Stock: ${ls.medicine_name}` : `Low Stock: ${ls.medicine_name}`,
      message:
        qty === 0
          ? 'No usable stock left. Consider ordering more or requesting a transfer.'
          : `Only ${qty} left (recommended minimum is ${min}).`,
      isRead: Boolean(ackAt),
      readAt: ackAt,
      createdAt: new Date().toISOString(),
      isSystemLive: true,
    });
  }

  for (const ex of expiryRows) {
    const days = Number(ex.days_left);
    const alertId = `live-exp-${ex.batch_number}`;
    const ackAt = acknowledgedAlerts[alertId] || null;
    liveAlerts.push({
      id: alertId,
      dbId: null,
      type: 'expiry_alert',
      severity: days < 0 ? 'critical' : 'warning',
      title:
        days < 0
          ? `Expired Stock: ${ex.medicine_name} (${ex.batch_number})`
          : `Expiring in ${days} day(s): ${ex.medicine_name} (${ex.batch_number})`,
      message:
        days < 0
          ? `Expired on ${ex.expiry_date}. Please remove it from Expiry Monitoring.`
          : `Expires on ${ex.expiry_date}. Use oldest stock first or share with another facility.`,
      isRead: Boolean(ackAt),
      readAt: ackAt,
      createdAt: new Date().toISOString(),
      isSystemLive: true,
    });
  }

  if (pendingTransferRows.length > 0) {
    const alertId = 'live-transfers-pending';
    const ackAt = acknowledgedAlerts[alertId] || null;
    liveAlerts.push({
      id: alertId,
      dbId: null,
      type: 'transfer_update',
      severity: 'info',
      title: `${pendingTransferRows.length} Active Medicine Transfer(s)`,
      message: 'Check pending approvals, deliveries, or incoming stock in Transfer Requests.',
      isRead: Boolean(ackAt),
      readAt: ackAt,
      createdAt: new Date().toISOString(),
      isSystemLive: true,
    });
  }

  const pendingPoCount = Number(pendingPoRows[0]?.count || 0);
  if (pendingPoCount > 0) {
    const alertId = 'live-po-pending';
    const ackAt = acknowledgedAlerts[alertId] || null;
    liveAlerts.push({
      id: alertId,
      dbId: null,
      type: 'procurement',
      severity: 'info',
      title: `${pendingPoCount} Pending Medicine Order(s)`,
      message: 'Review and approve pending orders in Procurement Planning.',
      isRead: Boolean(ackAt),
      readAt: ackAt,
      createdAt: new Date().toISOString(),
      isSystemLive: true,
    });
  }

  const allItems = [...storedNotifications, ...liveAlerts];
  const unreadCount = allItems.filter((i) => !i.isRead).length;

  return { allItems, liveAlerts, unreadCount, prefs, acknowledgedAlerts };
}

/**
 * GET /api/notifications
 * Returns stored facility notifications plus current stock & transfer alerts.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const filter = typeof req.query?.filter === 'string' ? req.query.filter : 'all';

    const { allItems, unreadCount } = await buildFacilityNotifications(facilityId, userId);
    const items = filter === 'unread' ? allItems.filter((i) => !i.isRead) : allItems;

    return res.status(200).json({
      ok: true,
      unreadCount,
      items,
    });
  }),
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;
    const rawId = decodeURIComponent(String(req.params.id || ''));

    if (rawId.startsWith('live-')) {
      const [[userRow]] = await pool.query(
        'SELECT notification_prefs_json FROM users WHERE id = ? LIMIT 1',
        [userId],
      );
      const prefs = parseUserPrefsJson(userRow?.notification_prefs_json);
      const acknowledgedAlerts =
        prefs.acknowledgedAlerts && typeof prefs.acknowledgedAlerts === 'object'
          ? { ...prefs.acknowledgedAlerts }
          : {};
      acknowledgedAlerts[rawId] = new Date().toISOString();

      await pool.query(
        'UPDATE users SET notification_prefs_json = ? WHERE id = ? AND facility_id = ?',
        [JSON.stringify({ ...prefs, acknowledgedAlerts }), userId, facilityId],
      );

      const { unreadCount } = await buildFacilityNotifications(facilityId, userId);
      return res.status(200).json({ ok: true, unreadCount, message: 'Marked as read.' });
    }

    const normalized = rawId.startsWith('db-') ? rawId.slice(3) : rawId;
    const id = Number(normalized);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid notification.');
    }

    await pool.query(
      `UPDATE notifications SET is_read = TRUE, read_at = NOW()
       WHERE id = ? AND facility_id = ?`,
      [id, facilityId],
    );

    const { unreadCount } = await buildFacilityNotifications(facilityId, userId);
    return res.status(200).json({ ok: true, unreadCount, message: 'Marked as read.' });
  }),
);

router.post(
  '/mark-all-read',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    await pool.query(
      `UPDATE notifications SET is_read = TRUE, read_at = NOW()
       WHERE facility_id = ? AND is_read = FALSE`,
      [facilityId],
    );

    const { liveAlerts, prefs, acknowledgedAlerts } = await buildFacilityNotifications(
      facilityId,
      userId,
    );
    const nowIso = new Date().toISOString();
    const nextAck = { ...acknowledgedAlerts };
    for (const alert of liveAlerts) {
      nextAck[alert.id] = nowIso;
    }

    await pool.query(
      'UPDATE users SET notification_prefs_json = ? WHERE id = ? AND facility_id = ?',
      [JSON.stringify({ ...prefs, acknowledgedAlerts: nextAck }), userId, facilityId],
    );

    return res.status(200).json({
      ok: true,
      unreadCount: 0,
      message: 'All notifications marked as read.',
    });
  }),
);

export default router;
