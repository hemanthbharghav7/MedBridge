import express from 'express';
import bcrypt from 'bcryptjs';
import pool, { withTransaction } from '../config/db.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import {
  authenticate,
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth.js';
import { logAuditEvent } from '../utils/auditLogger.js';

const router = express.Router();

const ALLOWED_FACILITY_TYPES = new Set([
  'Hospital',
  'Clinic',
  'Primary Healthcare Centre',
  'Other',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapFacilityRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    name: row.facility_name,
    facilityType: row.facility_type,
    pinCode: row.pin_code,
    city: row.city,
    state: row.state,
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    createdAt: row.created_at,
  };
}

function mapUserRow(row) {
  return {
    id: Number(row.id),
    facilityId: row.facility_id != null ? Number(row.facility_id) : null,
    fullName: row.full_name,
    email: row.email,
    phoneNumber: row.phone_number,
    role: row.role,
    acceptedTerms: Boolean(row.accepted_terms),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

function parseOptionalCoord(value, fieldName, min, max) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} must be a valid coordinate.`);
  }
  return num;
}

function validateSignupBody(body) {
  const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phoneNumber = typeof body?.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const acceptedTerms = body?.acceptedTerms === true;

  // Support both nested facility object (frontend authService.ts) and flat fields
  const facInput = body?.facility && typeof body.facility === 'object' ? body.facility : body;
  const facilityName =
    typeof facInput?.name === 'string'
      ? facInput.name.trim()
      : typeof body?.facilityName === 'string'
        ? body.facilityName.trim()
        : '';
  const facilityType =
    typeof facInput?.type === 'string'
      ? facInput.type.trim()
      : typeof body?.facilityType === 'string'
        ? body.facilityType.trim()
        : '';
  const pinCode = typeof facInput?.pinCode === 'string' ? facInput.pinCode.trim() : '';
  const city = typeof facInput?.city === 'string' ? facInput.city.trim() : '';
  const state = typeof facInput?.state === 'string' ? facInput.state.trim() : '';
  const latitude = parseOptionalCoord(facInput?.latitude, 'Latitude', -90, 90);
  const longitude = parseOptionalCoord(facInput?.longitude, 'Longitude', -180, 180);

  if (fullName.length < 2 || fullName.length > 120) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Full name must be between 2 and 120 characters.');
  }
  if (!EMAIL_REGEX.test(email) || email.length > 150) {
    throw new AppError(400, 'VALIDATION_ERROR', 'A valid email address is required.');
  }
  if (!/^[0-9+\-\s()]{7,20}$/.test(phoneNumber)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'A valid phone number (7-20 characters) is required.');
  }
  if (password.length < 8) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters long.');
  }
  if (!acceptedTerms) {
    throw new AppError(400, 'VALIDATION_ERROR', 'You must accept the terms and conditions.');
  }
  if (facilityName.length < 2 || facilityName.length > 150) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Facility name must be between 2 and 150 characters.');
  }
  if (!ALLOWED_FACILITY_TYPES.has(facilityType)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Facility type is invalid.');
  }
  if (pinCode.length < 4 || pinCode.length > 10) {
    throw new AppError(400, 'VALIDATION_ERROR', 'PIN code must be between 4 and 10 characters.');
  }
  if (!city || city.length > 100) {
    throw new AppError(400, 'VALIDATION_ERROR', 'City is required.');
  }
  if (!state || state.length > 100) {
    throw new AppError(400, 'VALIDATION_ERROR', 'State is required.');
  }

  return {
    fullName,
    email,
    phoneNumber,
    password,
    acceptedTerms,
    facility: {
      name: facilityName,
      type: facilityType,
      pinCode,
      city,
      state,
      latitude,
      longitude,
    },
  };
}

/**
 * POST /api/auth/facility/signup
 * Public Facility Manager + Facility registration inside a single MySQL transaction.
 */
router.post(
  '/facility/signup',
  asyncHandler(async (req, res) => {
    const input = validateSignupBody(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);

    const { user, facility } = await withTransaction(async (conn) => {
      const [existingUsers] = await conn.query(
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [input.email],
      );
      if (existingUsers.length > 0) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
      }

      const [facResult] = await conn.query(
        `INSERT INTO facilities
           (facility_name, facility_type, pin_code, city, state, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          input.facility.name,
          input.facility.type,
          input.facility.pinCode,
          input.facility.city,
          input.facility.state,
          input.facility.latitude,
          input.facility.longitude,
        ],
      );
      const facilityId = facResult.insertId;

      const [userResult] = await conn.query(
        `INSERT INTO users
           (facility_id, full_name, email, phone_number, password_hash, role, accepted_terms, is_active)
         VALUES (?, ?, ?, ?, ?, 'facility_manager', ?, TRUE)`,
        [
          facilityId,
          input.fullName,
          input.email,
          input.phoneNumber,
          passwordHash,
          input.acceptedTerms ? 1 : 0,
        ],
      );
      const userId = userResult.insertId;

      await logAuditEvent(conn, {
        userId,
        facilityId,
        action: 'FACILITY_SIGNUP',
        entityType: 'facility',
        entityId: facilityId,
        details: {
          email: input.email,
          facilityName: input.facility.name,
          facilityType: input.facility.type,
          pinCode: input.facility.pinCode,
          city: input.facility.city,
          state: input.facility.state,
        },
        req,
      });

      const [[userRow]] = await conn.query(
        `SELECT id, facility_id, full_name, email, phone_number, role, accepted_terms, is_active, created_at
         FROM users WHERE id = ? LIMIT 1`,
        [userId],
      );
      const [[facilityRow]] = await conn.query(
        `SELECT id, facility_name, facility_type, pin_code, city, state, latitude, longitude, created_at
         FROM facilities WHERE id = ? LIMIT 1`,
        [facilityId],
      );

      return {
        user: mapUserRow(userRow),
        facility: mapFacilityRow(facilityRow),
      };
    });

    const token = signAuthToken(user, false);
    setAuthCookie(res, token, false);

    return res.status(201).json({
      ok: true,
      token,
      user,
      facility,
    });
  }),
);

/**
 * POST /api/auth/facility/login
 * Authenticates a Facility Manager using bcryptjs password verification.
 */
router.post(
  '/facility/login',
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = req.body?.rememberMe === true;

    if (!EMAIL_REGEX.test(email) || !password) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Email and password are required.');
    }

    const [rows] = await pool.query(
      `SELECT
         u.id, u.facility_id, u.full_name, u.email, u.phone_number,
         u.password_hash, u.role, u.accepted_terms, u.is_active, u.created_at,
         f.id AS fac_id, f.facility_name, f.facility_type, f.pin_code,
         f.city, f.state, f.latitude, f.longitude, f.created_at AS fac_created_at
       FROM users u
       LEFT JOIN facilities f ON f.id = u.facility_id
       WHERE u.email = ? AND u.role = 'facility_manager'
       LIMIT 1`,
      [email],
    );

    const record = rows[0];
    if (!record || !record.is_active) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const passwordMatches = await bcrypt.compare(password, record.password_hash);
    if (!passwordMatches) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [record.id]);
    await logAuditEvent(pool, {
      userId: Number(record.id),
      facilityId: record.facility_id != null ? Number(record.facility_id) : null,
      action: 'FACILITY_LOGIN',
      entityType: 'user',
      entityId: Number(record.id),
      details: { email: record.email },
      req,
    });

    const user = mapUserRow(record);
    const facility = record.fac_id
      ? mapFacilityRow({
          id: record.fac_id,
          facility_name: record.facility_name,
          facility_type: record.facility_type,
          pin_code: record.pin_code,
          city: record.city,
          state: record.state,
          latitude: record.latitude,
          longitude: record.longitude,
          created_at: record.fac_created_at,
        })
      : null;

    const token = signAuthToken(user, rememberMe);
    setAuthCookie(res, token, rememberMe);

    return res.status(200).json({
      ok: true,
      token,
      user,
      facility,
    });
  }),
);

/**
 * POST /api/auth/admin/login
 * Authenticates an Administrator (role='admin') via bcryptjs verification.
 */
router.post(
  '/admin/login',
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = req.body?.rememberMe === true;

    if (!EMAIL_REGEX.test(email) || !password) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Email and password are required.');
    }

    const [rows] = await pool.query(
      `SELECT id, facility_id, full_name, email, phone_number, password_hash, role,
              accepted_terms, is_active, created_at
       FROM users
       WHERE email = ? AND role = 'admin'
       LIMIT 1`,
      [email],
    );

    const record = rows[0];
    if (!record || !record.is_active) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid administrator credentials.');
    }

    const passwordMatches = await bcrypt.compare(password, record.password_hash);
    if (!passwordMatches) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid administrator credentials.');
    }

    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [record.id]);
    await logAuditEvent(pool, {
      userId: Number(record.id),
      facilityId: null,
      action: 'ADMIN_LOGIN',
      entityType: 'user',
      entityId: Number(record.id),
      details: { email: record.email },
      req,
    });

    const user = mapUserRow(record);
    const token = signAuthToken(user, rememberMe);
    setAuthCookie(res, token, rememberMe);

    return res.status(200).json({
      ok: true,
      token,
      role: 'admin',
      user,
      message: 'Administrator authentication successful.',
    });
  }),
);

/**
 * GET /api/auth/me
 * Returns the authenticated user and their linked facility from MySQL.
 */
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT
         u.id, u.facility_id, u.full_name, u.email, u.phone_number,
         u.role, u.accepted_terms, u.is_active, u.created_at,
         f.id AS fac_id, f.facility_name, f.facility_type, f.pin_code,
         f.city, f.state, f.latitude, f.longitude, f.created_at AS fac_created_at
       FROM users u
       LEFT JOIN facilities f ON f.id = u.facility_id
       WHERE u.id = ?
       LIMIT 1`,
      [req.user.userId],
    );

    const record = rows[0];
    if (!record || !record.is_active) {
      throw new AppError(401, 'UNAUTHORIZED', 'User account not found or inactive.');
    }

    const user = mapUserRow(record);
    const facility = record.fac_id
      ? mapFacilityRow({
          id: record.fac_id,
          facility_name: record.facility_name,
          facility_type: record.facility_type,
          pin_code: record.pin_code,
          city: record.city,
          state: record.state,
          latitude: record.latitude,
          longitude: record.longitude,
          created_at: record.fac_created_at,
        })
      : null;

    return res.status(200).json({
      ok: true,
      user,
      facility,
    });
  }),
);

/**
 * POST /api/auth/forgot-password
 * Validates email & role and logs an audit entry without leaking whether the email exists.
 */
router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = req.body?.role === 'admin' ? 'admin' : 'facility_manager';

    if (!EMAIL_REGEX.test(email)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Enter a valid email address.');
    }

    const [rows] = await pool.query(
      `SELECT id, facility_id FROM users WHERE email = ? AND role = ? LIMIT 1`,
      [email, role],
    );

    if (rows[0]) {
      await logAuditEvent(pool, {
        userId: rows[0].id,
        facilityId: rows[0].facility_id,
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'user',
        entityId: rows[0].id,
        details: { email, role },
        req,
      });
    }

    return res.status(200).json({
      ok: true,
      message:
        'If an account matches that email address, password reset instructions have been queued.',
    });
  }),
);

/**
 * POST /api/auth/logout
 * Clears the HttpOnly session cookie.
 */
router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  return res.status(200).json({ ok: true, message: 'Logged out successfully.' });
});

export default router;
