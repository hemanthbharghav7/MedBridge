import express from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate, requireFacilityScope, requireRole } from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';

const router = express.Router();
router.use(authenticate, requireRole('facility_manager'), requireFacilityScope);

const DEFAULT_NOTIFICATION_PREFS = {
  lowStockAlerts: true,
  expiryAlerts: true,
  transferUpdates: true,
  procurementReminders: true,
  aiRecommendations: true,
};

const VALID_FACILITY_TYPES = new Set([
  'Hospital',
  'Clinic',
  'Primary Healthcare Centre',
  'Other',
]);

/**
 * GET /api/settings
 * Returns authorised facility details, manager account details, and notification preferences.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const userId = req.user.userId;

    const [[facilityRows], [userRows]] = await Promise.all([
      pool.query(
        `SELECT id, facility_name, facility_type, address_line, pin_code, city, state,
                latitude, longitude, contact_phone, contact_email
         FROM facilities WHERE id = ? LIMIT 1`,
        [facilityId],
      ),
      pool.query(
        `SELECT id, full_name, email, phone_number, role, notification_prefs_json
         FROM users WHERE id = ? AND facility_id = ? LIMIT 1`,
        [userId, facilityId],
      ),
    ]);

    const fac = facilityRows[0];
    const usr = userRows[0];
    if (!fac || !usr) {
      throw new AppError(404, 'NOT_FOUND', 'Facility or user record not found.');
    }

    let prefs = { ...DEFAULT_NOTIFICATION_PREFS };
    if (usr.notification_prefs_json) {
      try {
        const parsed =
          typeof usr.notification_prefs_json === 'string'
            ? JSON.parse(usr.notification_prefs_json)
            : usr.notification_prefs_json;
        prefs = { ...DEFAULT_NOTIFICATION_PREFS, ...parsed };
      } catch {
        // Keep defaults
      }
    }

    return res.status(200).json({
      ok: true,
      facility: {
        id: Number(fac.id),
        facilityName: fac.facility_name,
        facilityType: fac.facility_type,
        addressLine: fac.address_line || '',
        pinCode: fac.pin_code,
        city: fac.city,
        state: fac.state,
        latitude: fac.latitude != null ? Number(fac.latitude) : null,
        longitude: fac.longitude != null ? Number(fac.longitude) : null,
        contactPhone: fac.contact_phone || '',
        contactEmail: fac.contact_email || '',
      },
      account: {
        id: Number(usr.id),
        fullName: usr.full_name,
        email: usr.email,
        phoneNumber: usr.phone_number,
        role: usr.role,
      },
      notificationPreferences: prefs,
    });
  }),
);

/**
 * PATCH /api/settings/facility
 * Updates authorised facility details strictly for req.user.facilityId.
 * Never allows changing facility ownership.
 */
router.patch(
  '/facility',
  asyncHandler(async (req, res) => {
    const facilityId = req.user.facilityId;
    const contactPhone =
      typeof req.body?.contactPhone === 'string' ? req.body.contactPhone.trim().slice(0, 20) : null;
    const contactEmail =
      typeof req.body?.contactEmail === 'string' ? req.body.contactEmail.trim().slice(0, 150) : null;

    if (contactPhone && contactPhone.replace(/[\s\-()+]/g, '').length < 7) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid contact phone number.');
    }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid contact email address.');
    }

    await pool.query(
      `UPDATE facilities
       SET contact_phone = ?, contact_email = ?
       WHERE id = ?`,
      [contactPhone || null, contactEmail || null, facilityId],
    );

    await logAuditEvent(pool, {
      userId: req.user.userId,
      facilityId,
      action: 'FACILITY_CONTACT_UPDATED',
      entityType: 'facility',
      entityId: facilityId,
      details: { contactPhone: contactPhone || null, contactEmail: contactEmail || null },
      req,
    });

    return res.status(200).json({ ok: true, message: 'Facility details updated successfully.' });
  }),
);

/**
 * PATCH /api/settings/account
 * Updates manager fullName, phoneNumber, and notification preferences.
 */
router.patch(
  '/account',
  asyncHandler(async (req, res) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const phoneNumber =
      typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber.trim() : '';
    const prefs = req.body?.notificationPreferences;

    if (!fullName || fullName.length < 2) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Full name is required.');
    }
    if (!phoneNumber || phoneNumber.replace(/[\s\-()+]/g, '').length < 7) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid phone number.');
    }

    const [[existingUser]] = await pool.query(
      'SELECT notification_prefs_json FROM users WHERE id = ? AND facility_id = ? LIMIT 1',
      [req.user.userId, req.user.facilityId],
    );
    let existingPrefs = {};
    try {
      existingPrefs =
        typeof existingUser?.notification_prefs_json === 'string'
          ? JSON.parse(existingUser.notification_prefs_json) || {}
          : existingUser?.notification_prefs_json || {};
    } catch {
      existingPrefs = {};
    }

    const sanitizedPrefs = {
      ...existingPrefs,
      lowStockAlerts: (prefs?.lowStockAlerts ?? prefs?.lowStock) !== false,
      expiryAlerts: (prefs?.expiryAlerts ?? prefs?.nearExpiry) !== false,
      transferUpdates: prefs?.transferUpdates !== false,
      procurementReminders: prefs?.procurementReminders !== false,
      aiRecommendations: prefs?.aiRecommendations !== false,
    };

    await pool.query(
      `UPDATE users
       SET full_name = ?, phone_number = ?, notification_prefs_json = ?
       WHERE id = ? AND facility_id = ?`,
      [
        fullName,
        phoneNumber,
        JSON.stringify(sanitizedPrefs),
        req.user.userId,
        req.user.facilityId,
      ],
    );

    return res.status(200).json({ ok: true, message: 'Account & notification preferences saved.' });
  }),
);

/**
 * PATCH /api/settings/password
 * Changes the authenticated manager's password after verifying currentPassword.
 */
router.patch(
  '/password',
  asyncHandler(async (req, res) => {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Current and new password are required.');
    }
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'New password must be at least 8 characters with uppercase, lowercase, and a number.',
      );
    }

    const [[user]] = await pool.query(
      'SELECT id, password_hash FROM users WHERE id = ? AND facility_id = ? LIMIT 1',
      [req.user.userId, req.user.facilityId],
    );
    if (!user) {
      throw new AppError(404, 'NOT_FOUND', 'User not found.');
    }

    const matches = await bcrypt.compare(currentPassword, user.password_hash);
    if (!matches) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect.');
    }

    const nextHash = await bcrypt.hash(newPassword, 12);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [nextHash, user.id]);

    await logAuditEvent(pool, {
      userId: req.user.userId,
      facilityId: req.user.facilityId,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: user.id,
      req,
    });

    return res.status(200).json({ ok: true, message: 'Password updated successfully.' });
  }),
);

export default router;
