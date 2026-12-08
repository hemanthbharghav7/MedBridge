import express from 'express';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';
import { ensureMedicineWithCode } from '../utils/medicineHelper.js';

const router = express.Router();
router.use(authenticate, requireRole('admin'));

/**
 * GET /api/admin/overview
 * Network-wide KPIs, plain-English summary, and recent activity across all centres.
 */
router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [
      [[facStats]],
      [[stockStats]],
      [[transferStats]],
      [[shortageStats]],
      [[medReqStats]],
      [alertCentres],
      [recentTransfers],
    ] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) AS totalCentres,
                SUM(CASE WHEN is_active = TRUE THEN 1 ELSE 0 END) AS activeCentres
         FROM facilities`,
      ),
      pool.query(
        `SELECT
           COALESCE(SUM(CASE WHEN expiry_date >= CURDATE() THEN quantity ELSE 0 END), 0) AS totalUsableUnits,
           SUM(CASE WHEN quantity > 0 AND expiry_date < CURDATE() THEN 1 ELSE 0 END) AS expiredBatchesCount,
           SUM(CASE WHEN quantity > 0 AND expiry_date >= CURDATE() AND DATEDIFF(expiry_date, CURDATE()) <= 30 THEN 1 ELSE 0 END) AS nearExpiryBatchesCount,
           COUNT(DISTINCT CASE WHEN quantity > 0 AND (expiry_date < CURDATE() OR quantity <= min_threshold) THEN facility_id END) AS centresNeedingAttention
         FROM medicine_batches`,
      ),
      pool.query(
        `SELECT
           SUM(CASE WHEN status IN ('suggested', 'awaiting_approval', 'approved', 'dispatched', 'pending', 'in_transit') THEN 1 ELSE 0 END) AS activeTransfersCount,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completedTransfersCount
         FROM transfer_requests`,
      ),
      pool.query(
        `SELECT
           (SELECT COUNT(*) FROM shortage_requests WHERE status = 'open') AS openShortagesCount,
           (SELECT COUNT(*) FROM surplus_listings WHERE status = 'available') AS openSurplusCount`,
      ),
      pool.query(
        `SELECT COUNT(*) AS pendingMedicineRequestsCount FROM medicine_requests WHERE status = 'pending'`,
      ),
      pool.query(
        `SELECT f.id, f.facility_name, f.city, f.state,
                SUM(CASE WHEN mb.quantity > 0 AND mb.expiry_date < CURDATE() THEN 1 ELSE 0 END) AS expiredCount,
                SUM(CASE WHEN mb.quantity > 0 AND mb.expiry_date >= CURDATE() AND mb.quantity <= mb.min_threshold THEN 1 ELSE 0 END) AS lowStockCount
         FROM facilities f
         LEFT JOIN medicine_batches mb ON mb.facility_id = f.id
         GROUP BY f.id, f.facility_name, f.city, f.state
         HAVING expiredCount > 0 OR lowStockCount > 0
         ORDER BY expiredCount DESC, lowStockCount DESC
         LIMIT 6`,
      ),
      pool.query(
        `SELECT tr.id, tr.status, tr.quantity_requested, tr.quantity_approved, tr.created_at,
                m.medicine_name, sf.facility_name AS from_name, df.facility_name AS to_name
         FROM transfer_requests tr
         INNER JOIN medicines m ON m.id = tr.medicine_id
         INNER JOIN facilities sf ON sf.id = tr.from_facility_id
         INNER JOIN facilities df ON df.id = tr.to_facility_id
         ORDER BY tr.created_at DESC
         LIMIT 6`,
      ),
    ]);

    const totalCentres = Number(facStats?.totalCentres || 0);
    const activeCentres = Number(facStats?.activeCentres || 0);
    const totalUsableUnits = Number(stockStats?.totalUsableUnits || 0);
    const expiredBatchesCount = Number(stockStats?.expiredBatchesCount || 0);
    const nearExpiryBatchesCount = Number(stockStats?.nearExpiryBatchesCount || 0);
    const centresNeedingAttention = Number(stockStats?.centresNeedingAttention || 0);
    const activeTransfersCount = Number(transferStats?.activeTransfersCount || 0);
    const completedTransfersCount = Number(transferStats?.completedTransfersCount || 0);
    const openShortagesCount = Number(shortageStats?.openShortagesCount || 0);
    const openSurplusCount = Number(shortageStats?.openSurplusCount || 0);
    const pendingMedicineRequestsCount = Number(medReqStats?.pendingMedicineRequestsCount || 0);

    const networkSummary = `${activeCentres} of ${totalCentres} registered centres are active, holding ${totalUsableUnits.toLocaleString()} usable medicine units. ${
      centresNeedingAttention > 0
        ? `${centresNeedingAttention} centre(s) have low stock or expired batches (${expiredBatchesCount} expired, ${nearExpiryBatchesCount} expiring within 30 days). `
        : 'All centres are currently within safe stock and expiry levels. '
    }${activeTransfersCount} transfer(s) are currently in progress and ${openShortagesCount} open shortage request(s) are posted across the network.`;

    return res.status(200).json({
      ok: true,
      kpis: {
        totalCentres,
        activeCentres,
        totalUsableUnits,
        centresNeedingAttention,
        expiredBatchesCount,
        nearExpiryBatchesCount,
        activeTransfersCount,
        completedTransfersCount,
        openShortagesCount,
        openSurplusCount,
        pendingMedicineRequestsCount,
      },
      networkSummary,
      alertCentres: alertCentres.map((c) => ({
        id: Number(c.id),
        facilityName: c.facility_name,
        location: `${c.city}, ${c.state}`,
        expiredCount: Number(c.expiredCount || 0),
        lowStockCount: Number(c.lowStockCount || 0),
      })),
      recentTransfers: recentTransfers.map((t) => ({
        id: Number(t.id),
        status: t.status,
        quantity: Number(t.quantity_approved || t.quantity_requested),
        medicineName: t.medicine_name,
        fromFacilityName: t.from_name,
        toFacilityName: t.to_name,
        createdAt: t.created_at,
      })),
    });
  }),
);

/**
 * GET /api/admin/centres
 * Lists every facility with coordinates, manager info, and live stock/alert counts for the map.
 */
router.get(
  '/centres',
  asyncHandler(async (_req, res) => {
    const [rows] = await pool.query(
      `SELECT
         f.id, f.facility_name, f.facility_type, f.address_line, f.pin_code,
         f.city, f.state, f.latitude, f.longitude, f.contact_phone, f.contact_email, f.is_active,
         (SELECT full_name FROM users u WHERE u.facility_id = f.id AND u.role = 'facility_manager' ORDER BY u.id ASC LIMIT 1) AS manager_name,
         (SELECT email FROM users u WHERE u.facility_id = f.id AND u.role = 'facility_manager' ORDER BY u.id ASC LIMIT 1) AS manager_email,
         (SELECT COUNT(DISTINCT medicine_id) FROM medicine_batches mb WHERE mb.facility_id = f.id AND mb.quantity > 0) AS total_medicines,
         (SELECT COALESCE(SUM(CASE WHEN expiry_date >= CURDATE() THEN quantity ELSE 0 END), 0) FROM medicine_batches mb WHERE mb.facility_id = f.id) AS usable_units,
         (SELECT COUNT(*) FROM medicine_batches mb WHERE mb.facility_id = f.id AND mb.quantity > 0 AND mb.expiry_date < CURDATE()) AS expired_batches,
         (SELECT COUNT(*) FROM medicine_batches mb WHERE mb.facility_id = f.id AND mb.quantity > 0 AND mb.expiry_date >= CURDATE() AND DATEDIFF(mb.expiry_date, CURDATE()) <= 30) AS near_expiry_batches,
         (SELECT COUNT(*) FROM medicine_batches mb WHERE mb.facility_id = f.id AND mb.quantity > 0 AND mb.expiry_date >= CURDATE() AND mb.quantity <= mb.min_threshold) AS low_stock_batches,
         (SELECT COUNT(*) FROM shortage_requests sr WHERE sr.facility_id = f.id AND sr.status = 'open') AS open_shortages,
         (SELECT COUNT(*) FROM surplus_listings sl WHERE sl.facility_id = f.id AND sl.status = 'available') AS open_surplus
       FROM facilities f
       ORDER BY f.facility_name ASC`,
    );

    const items = rows.map((r) => {
      const expiredBatches = Number(r.expired_batches || 0);
      const lowStockBatches = Number(r.low_stock_batches || 0);
      const nearExpiryBatches = Number(r.near_expiry_batches || 0);
      const isActive = Boolean(r.is_active);

      let healthStatus = 'healthy';
      if (!isActive) healthStatus = 'inactive';
      else if (expiredBatches > 0 || lowStockBatches > 0) healthStatus = 'alert';
      else if (nearExpiryBatches > 0) healthStatus = 'warning';

      return {
        id: Number(r.id),
        facilityName: r.facility_name,
        facilityType: r.facility_type,
        addressLine: r.address_line || null,
        pinCode: r.pin_code,
        city: r.city,
        state: r.state,
        latitude: r.latitude != null ? Number(r.latitude) : null,
        longitude: r.longitude != null ? Number(r.longitude) : null,
        contactPhone: r.contact_phone || null,
        contactEmail: r.contact_email || null,
        isActive,
        managerName: r.manager_name || null,
        managerEmail: r.manager_email || null,
        totalMedicines: Number(r.total_medicines || 0),
        usableUnits: Number(r.usable_units || 0),
        expiredBatches,
        nearExpiryBatches,
        lowStockBatches,
        openShortages: Number(r.open_shortages || 0),
        openSurplus: Number(r.open_surplus || 0),
        healthStatus,
      };
    });

    return res.status(200).json({ ok: true, items });
  }),
);

/**
 * GET /api/admin/centres/:id
 * Full details + complete live stock batches + shortages + surplus + transfers for one centre.
 */
router.get(
  '/centres/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid centre ID.');
    }

    const [[facility]] = await pool.query(
      `SELECT id, facility_name, facility_type, address_line, pin_code, city, state,
              latitude, longitude, contact_phone, contact_email, is_active, created_at
       FROM facilities
       WHERE id = ?
       LIMIT 1`,
      [id],
    );
    if (!facility) {
      throw new AppError(404, 'NOT_FOUND', 'Centre not found.');
    }

    const [[managers], [batches], [shortages], [surplus], [transfers]] = await Promise.all([
      pool.query(
        `SELECT id, full_name, email, phone_number, is_active, last_login_at
         FROM users
         WHERE facility_id = ? AND role = 'facility_manager'
         ORDER BY id ASC`,
        [id],
      ),
      pool.query(
        `SELECT mb.id, mb.batch_number, mb.quantity, mb.unit, mb.min_threshold, mb.max_threshold,
                mb.supplier_name, DATE_FORMAT(mb.expiry_date, '%Y-%m-%d') AS expiry_date,
                DATEDIFF(mb.expiry_date, CURDATE()) AS days_remaining,
                mb.status, m.medicine_code, m.medicine_name, m.generic_name
         FROM medicine_batches mb
         INNER JOIN medicines m ON m.id = mb.medicine_id
         WHERE mb.facility_id = ? AND mb.quantity > 0
         ORDER BY mb.expiry_date ASC, m.medicine_name ASC`,
        [id],
      ),
      pool.query(
        `SELECT id, medicine_name, medicine_code, quantity_needed, unit, urgency, status, notes, created_at
         FROM shortage_requests
         WHERE facility_id = ?
         ORDER BY created_at DESC
         LIMIT 20`,
        [id],
      ),
      pool.query(
        `SELECT id, medicine_name, medicine_code, batch_number, quantity_available, unit,
                DATE_FORMAT(expiry_date, '%Y-%m-%d') AS expiry_date, status, notes
         FROM surplus_listings
         WHERE facility_id = ?
         ORDER BY created_at DESC
         LIMIT 20`,
        [id],
      ),
      pool.query(
        `SELECT tr.id, tr.from_facility_id, tr.to_facility_id, tr.quantity_requested, tr.quantity_approved,
                tr.status, tr.created_at, m.medicine_name,
                sf.facility_name AS from_name, df.facility_name AS to_name
         FROM transfer_requests tr
         INNER JOIN medicines m ON m.id = tr.medicine_id
         INNER JOIN facilities sf ON sf.id = tr.from_facility_id
         INNER JOIN facilities df ON df.id = tr.to_facility_id
         WHERE tr.from_facility_id = ? OR tr.to_facility_id = ?
         ORDER BY tr.created_at DESC
         LIMIT 20`,
        [id, id],
      ),
    ]);

    return res.status(200).json({
      ok: true,
      facility: {
        id: Number(facility.id),
        facilityName: facility.facility_name,
        facilityType: facility.facility_type,
        addressLine: facility.address_line || null,
        pinCode: facility.pin_code,
        city: facility.city,
        state: facility.state,
        latitude: facility.latitude != null ? Number(facility.latitude) : null,
        longitude: facility.longitude != null ? Number(facility.longitude) : null,
        contactPhone: facility.contact_phone || null,
        contactEmail: facility.contact_email || null,
        isActive: Boolean(facility.is_active),
        createdAt: facility.created_at,
      },
      managers: managers.map((u) => ({
        id: Number(u.id),
        fullName: u.full_name,
        email: u.email,
        phoneNumber: u.phone_number,
        isActive: Boolean(u.is_active),
        lastLoginAt: u.last_login_at,
      })),
      batches: batches.map((b) => ({
        id: Number(b.id),
        medicineCode: b.medicine_code || '',
        medicineName: b.medicine_name,
        genericName: b.generic_name || null,
        batchNumber: b.batch_number,
        quantity: Number(b.quantity),
        unit: b.unit,
        minThreshold: Number(b.min_threshold),
        expiryDate: b.expiry_date,
        daysRemaining: Number(b.days_remaining),
        supplierName: b.supplier_name || null,
        status: b.status,
      })),
      shortages: shortages.map((s) => ({
        id: Number(s.id),
        medicineName: s.medicine_name,
        medicineCode: s.medicine_code || '',
        quantityNeeded: Number(s.quantity_needed),
        unit: s.unit,
        urgency: s.urgency,
        status: s.status,
        notes: s.notes || null,
        createdAt: s.created_at,
      })),
      surplus: surplus.map((sl) => ({
        id: Number(sl.id),
        medicineName: sl.medicine_name,
        medicineCode: sl.medicine_code || '',
        batchNumber: sl.batch_number,
        quantityAvailable: Number(sl.quantity_available),
        unit: sl.unit,
        expiryDate: sl.expiry_date,
        status: sl.status,
        notes: sl.notes || null,
      })),
      transfers: transfers.map((t) => ({
        id: Number(t.id),
        direction: Number(t.from_facility_id) === id ? 'outgoing' : 'incoming',
        medicineName: t.medicine_name,
        fromFacilityName: t.from_name,
        toFacilityName: t.to_name,
        quantity: Number(t.quantity_approved || t.quantity_requested),
        status: t.status,
        createdAt: t.created_at,
      })),
    });
  }),
);

/**
 * PATCH /api/admin/centres/:id/status
 */
router.patch(
  '/centres/:id/status',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const isActive = Boolean(req.body?.isActive);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid centre ID.');
    }

    const [upd] = await pool.query('UPDATE facilities SET is_active = ? WHERE id = ?', [
      isActive,
      id,
    ]);
    if (upd.affectedRows === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Centre not found.');
    }

    await logAuditEvent(pool, {
      userId: req.user.userId,
      facilityId: id,
      action: isActive ? 'ADMIN_CENTRE_ACTIVATED' : 'ADMIN_CENTRE_PAUSED',
      entityType: 'facility',
      entityId: id,
      details: { isActive },
      req,
    });

    return res.status(200).json({
      ok: true,
      message: isActive ? 'Centre activated.' : 'Centre paused.',
    });
  }),
);

/**
 * GET /api/admin/transfers
 * All network transfers, shortage requests, and surplus listings.
 */
router.get(
  '/transfers',
  asyncHandler(async (_req, res) => {
    const [[transfers], [shortages], [surplus]] = await Promise.all([
      pool.query(
        `SELECT tr.id, tr.status, tr.quantity_requested, tr.quantity_approved, tr.quantity_received,
                tr.urgency, tr.reason, tr.created_at,
                m.medicine_name, m.medicine_code,
                sf.facility_name AS from_name, sf.city AS from_city,
                df.facility_name AS to_name, df.city AS to_city
         FROM transfer_requests tr
         INNER JOIN medicines m ON m.id = tr.medicine_id
         INNER JOIN facilities sf ON sf.id = tr.from_facility_id
         INNER JOIN facilities df ON df.id = tr.to_facility_id
         ORDER BY tr.created_at DESC
         LIMIT 100`,
      ),
      pool.query(
        `SELECT sr.id, sr.medicine_name, sr.medicine_code, sr.quantity_needed, sr.unit,
                sr.urgency, sr.status, sr.notes, sr.created_at, f.facility_name, f.city
         FROM shortage_requests sr
         INNER JOIN facilities f ON f.id = sr.facility_id
         ORDER BY sr.created_at DESC
         LIMIT 50`,
      ),
      pool.query(
        `SELECT sl.id, sl.medicine_name, sl.medicine_code, sl.batch_number, sl.quantity_available,
                sl.unit, DATE_FORMAT(sl.expiry_date, '%Y-%m-%d') AS expiry_date, sl.status,
                sl.created_at, f.facility_name, f.city
         FROM surplus_listings sl
         INNER JOIN facilities f ON f.id = sl.facility_id
         ORDER BY sl.created_at DESC
         LIMIT 50`,
      ),
    ]);

    return res.status(200).json({
      ok: true,
      transfers: transfers.map((t) => ({
        id: Number(t.id),
        status: t.status,
        quantityRequested: Number(t.quantity_requested),
        quantityApproved: t.quantity_approved != null ? Number(t.quantity_approved) : null,
        quantityReceived: t.quantity_received != null ? Number(t.quantity_received) : null,
        urgency: t.urgency,
        reason: t.reason || null,
        medicineName: t.medicine_name,
        medicineCode: t.medicine_code || '',
        fromFacilityName: t.from_name,
        fromCity: t.from_city,
        toFacilityName: t.to_name,
        toCity: t.to_city,
        createdAt: t.created_at,
      })),
      shortages: shortages.map((s) => ({
        id: Number(s.id),
        medicineName: s.medicine_name,
        medicineCode: s.medicine_code || '',
        quantityNeeded: Number(s.quantity_needed),
        unit: s.unit,
        urgency: s.urgency,
        status: s.status,
        notes: s.notes || null,
        facilityName: s.facility_name,
        city: s.city,
        createdAt: s.created_at,
      })),
      surplus: surplus.map((sl) => ({
        id: Number(sl.id),
        medicineName: sl.medicine_name,
        medicineCode: sl.medicine_code || '',
        batchNumber: sl.batch_number,
        quantityAvailable: Number(sl.quantity_available),
        unit: sl.unit,
        expiryDate: sl.expiry_date,
        status: sl.status,
        facilityName: sl.facility_name,
        city: sl.city,
        createdAt: sl.created_at,
      })),
    });
  }),
);

/**
 * GET /api/admin/medicines
 */
router.get(
  '/medicines',
  asyncHandler(async (_req, res) => {
    const [[medicines], [requests]] = await Promise.all([
      pool.query(
        `SELECT m.id, m.medicine_code, m.medicine_name, m.generic_name, m.strength, m.dosage_form, m.unit,
                COALESCE(SUM(CASE WHEN mb.quantity > 0 AND mb.expiry_date >= CURDATE() THEN mb.quantity ELSE 0 END), 0) AS network_stock,
                COUNT(DISTINCT CASE WHEN mb.quantity > 0 THEN mb.facility_id END) AS centres_holding
         FROM medicines m
         LEFT JOIN medicine_batches mb ON mb.medicine_id = m.id
         GROUP BY m.id, m.medicine_code, m.medicine_name, m.generic_name, m.strength, m.dosage_form, m.unit
         ORDER BY m.medicine_name ASC
         LIMIT 200`,
      ),
      pool.query(
        `SELECT mr.id, mr.medicine_name, mr.generic_name, mr.strength, mr.dosage_form, mr.unit,
                mr.reason, mr.status, mr.created_at,
                f.facility_name, u.full_name AS requested_by_name
         FROM medicine_requests mr
         INNER JOIN facilities f ON f.id = mr.facility_id
         LEFT JOIN users u ON u.id = mr.requested_by
         ORDER BY FIELD(mr.status, 'pending', 'approved', 'rejected'), mr.created_at DESC
         LIMIT 100`,
      ),
    ]);

    return res.status(200).json({
      ok: true,
      medicines: medicines.map((m) => ({
        id: Number(m.id),
        medicineCode: m.medicine_code || '',
        medicineName: m.medicine_name,
        genericName: m.generic_name || null,
        strength: m.strength || null,
        dosageForm: m.dosage_form || null,
        unit: m.unit,
        networkStock: Number(m.network_stock || 0),
        centresHolding: Number(m.centres_holding || 0),
      })),
      requests: requests.map((r) => ({
        id: Number(r.id),
        medicineName: r.medicine_name,
        genericName: r.generic_name || null,
        strength: r.strength || null,
        dosageForm: r.dosage_form || null,
        unit: r.unit,
        reason: r.reason || null,
        status: r.status,
        facilityName: r.facility_name,
        requestedByName: r.requested_by_name || 'Facility Manager',
        createdAt: r.created_at,
      })),
    });
  }),
);

/**
 * PATCH /api/admin/medicine-requests/:id
 * Approves (adding to shared medicines table) or rejects a facility medicine request.
 */
router.patch(
  '/medicine-requests/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : '';
    if (!Number.isInteger(id) || id <= 0 || !decision) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Valid request ID and decision are required.');
    }

    const result = await withTransaction(async (conn) => {
      const [[mr]] = await conn.query('SELECT * FROM medicine_requests WHERE id = ? LIMIT 1', [id]);
      if (!mr) throw new AppError(404, 'NOT_FOUND', 'Medicine request not found.');

      let createdCode = null;
      if (decision === 'approved') {
        const ensured = await ensureMedicineWithCode(conn, {
          medicineName: mr.medicine_name,
          genericName: mr.generic_name,
          dosageForm: mr.dosage_form,
          strength: mr.strength,
          unit: mr.unit || 'units',
        });
        createdCode = ensured.medicineCode;
      }

      await conn.query('UPDATE medicine_requests SET status = ? WHERE id = ?', [decision, id]);

      await conn.query(
        `INSERT INTO notifications (facility_id, type, severity, title, message)
         VALUES (?, 'system', ?, ?, ?)`,
        [
          mr.facility_id,
          decision === 'approved' ? 'info' : 'warning',
          `Medicine Request ${decision === 'approved' ? 'Approved' : 'Declined'}: ${mr.medicine_name}`,
          decision === 'approved'
            ? `${mr.medicine_name} has been added to the shared medicine list (${createdCode}).`
            : `Your request for ${mr.medicine_name} was declined by the administrator.`,
        ],
      );

      await logAuditEvent(conn, {
        userId: req.user.userId,
        facilityId: Number(mr.facility_id),
        action: decision === 'approved' ? 'ADMIN_MEDICINE_APPROVED' : 'ADMIN_MEDICINE_REJECTED',
        entityType: 'medicine_request',
        entityId: id,
        details: { medicineName: mr.medicine_name, createdCode },
        req,
      });

      return { medicineName: mr.medicine_name, createdCode };
    });

    return res.status(200).json({
      ok: true,
      message:
        decision === 'approved'
          ? `Approved ${result.medicineName} (${result.createdCode}).`
          : `Declined ${result.medicineName}.`,
    });
  }),
);

/**
 * GET /api/admin/users
 */
router.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const [rows] = await pool.query(
      `SELECT u.id, u.facility_id, u.full_name, u.email, u.phone_number, u.role, u.is_active,
              u.last_login_at, u.created_at, f.facility_name
       FROM users u
       LEFT JOIN facilities f ON f.id = u.facility_id
       ORDER BY FIELD(u.role, 'admin', 'facility_manager'), u.created_at DESC`,
    );

    return res.status(200).json({
      ok: true,
      items: rows.map((u) => ({
        id: Number(u.id),
        facilityId: u.facility_id != null ? Number(u.facility_id) : null,
        facilityName: u.facility_name || null,
        fullName: u.full_name,
        email: u.email,
        phoneNumber: u.phone_number,
        role: u.role,
        isActive: Boolean(u.is_active),
        lastLoginAt: u.last_login_at,
        createdAt: u.created_at,
      })),
    });
  }),
);

/**
 * PATCH /api/admin/users/:id/status
 */
router.patch(
  '/users/:id/status',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const isActive = Boolean(req.body?.isActive);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid user ID.');
    }
    if (id === Number(req.user.userId) && !isActive) {
      throw new AppError(400, 'VALIDATION_ERROR', 'You cannot deactivate your own admin account.');
    }

    const [upd] = await pool.query('UPDATE users SET is_active = ? WHERE id = ?', [isActive, id]);
    if (upd.affectedRows === 0) {
      throw new AppError(404, 'NOT_FOUND', 'User not found.');
    }

    return res.status(200).json({
      ok: true,
      message: isActive ? 'User account activated.' : 'User account paused.',
    });
  }),
);

/**
 * GET /api/admin/audit
 */
router.get(
  '/audit',
  asyncHandler(async (req, res) => {
    const search = typeof req.query?.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const params = [];
    let whereSql = '';
    if (search) {
      whereSql = `WHERE LOWER(al.action) LIKE ? OR LOWER(COALESCE(f.facility_name, '')) LIKE ? OR LOWER(COALESCE(u.full_name, '')) LIKE ?`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [rows] = await pool.query(
      `SELECT al.id, al.action, al.entity_type, al.entity_id, al.details_json, al.created_at,
              u.full_name AS actor_name, f.facility_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       LEFT JOIN facilities f ON f.id = al.facility_id
       ${whereSql}
       ORDER BY al.created_at DESC
       LIMIT 100`,
      params,
    );

    return res.status(200).json({
      ok: true,
      items: rows.map((r) => ({
        id: Number(r.id),
        action: r.action,
        entityType: r.entity_type || null,
        entityId: r.entity_id != null ? Number(r.entity_id) : null,
        details: r.details_json || null,
        actorName: r.actor_name || 'System',
        facilityName: r.facility_name || 'Network',
        createdAt: r.created_at,
      })),
    });
  }),
);

export default router;
