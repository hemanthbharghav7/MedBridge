import jwt from 'jsonwebtoken';
import { AppError } from './errorHandler.js';

const AUTH_COOKIE_NAME = 'medbridge_token';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new AppError(
      500,
      'SERVER_CONFIG_ERROR',
      'JWT_SECRET is not configured on the server.',
    );
  }
  return secret;
}

function parseCookies(cookieHeader) {
  if (!cookieHeader || typeof cookieHeader !== 'string') return {};
  const cookies = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[AUTH_COOKIE_NAME] || null;
}

/**
 * Signs a JWT containing the authenticated user's identity and facility scope.
 */
export function signAuthToken(user, rememberMe = false) {
  const payload = {
    userId: Number(user.id),
    facilityId: user.facilityId != null ? Number(user.facilityId) : null,
    role: user.role,
    email: user.email,
    fullName: user.fullName,
  };

  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: rememberMe ? '30d' : '7d',
  });
}

/**
 * Sets an HttpOnly auth cookie so browser clients using credentials: 'include'
 * authenticate seamlessly alongside Bearer token clients.
 */
export function setAuthCookie(res, token, rememberMe = false) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
    maxAge: (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res) {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
  });
}

/**
 * Verifies the JWT from Bearer header or cookie and attaches req.user.
 */
export function authenticate(req, _res, next) {
  const token = extractToken(req);
  if (!token) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch (err) {
    return next(err);
  }

  if (!decoded || !decoded.userId || !decoded.role) {
    return next(new AppError(401, 'INVALID_TOKEN', 'Authentication token payload is invalid.'));
  }

  req.user = {
    userId: Number(decoded.userId),
    facilityId: decoded.facilityId != null ? Number(decoded.facilityId) : null,
    role: decoded.role,
    email: decoded.email,
    fullName: decoded.fullName,
  };

  return next();
}

/**
 * Restricts route access to one or more explicit roles.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to access this resource.'),
      );
    }
    return next();
  };
}

/**
 * Enforces strict facility ownership on facility-scoped endpoints.
 * Rejects missing facilityId or any mismatched client-supplied facilityId.
 */
export function requireFacilityScope(req, _res, next) {
  if (!req.user) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
  }

  const facilityId = Number(req.user.facilityId);
  if (!Number.isInteger(facilityId) || facilityId <= 0) {
    return next(
      new AppError(403, 'FACILITY_REQUIRED', 'No healthcare facility is linked to this account.'),
    );
  }

  const requestedFacilityId =
    req.params?.facilityId ?? req.query?.facilityId ?? req.body?.facilityId;

  if (
    requestedFacilityId !== undefined &&
    requestedFacilityId !== null &&
    String(requestedFacilityId).trim() !== '' &&
    Number(requestedFacilityId) !== facilityId
  ) {
    return next(
      new AppError(403, 'FACILITY_MISMATCH', 'Cross-facility access is strictly prohibited.'),
    );
  }

  req.user.facilityId = facilityId;
  return next();
}
