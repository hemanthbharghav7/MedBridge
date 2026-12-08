/**
 * Application error with explicit HTTP status and machine-readable code.
 */
export class AppError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Wraps async Express route handlers and forwards rejections to errorHandler.
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Handles unmatched API routes with a uniform JSON 404 response.
 */
export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found.`));
}

const MYSQL_ERROR_MAP = {
  ER_DUP_ENTRY: {
    statusCode: 409,
    code: 'DUPLICATE_ENTRY',
    message: 'A record with this unique identifier already exists.',
  },
  ER_NO_REFERENCED_ROW_2: {
    statusCode: 400,
    code: 'INVALID_REFERENCE',
    message: 'Referenced facility, medicine, or user record does not exist.',
  },
  ER_ACCESS_DENIED_ERROR: {
    statusCode: 503,
    code: 'DB_AUTH_ERROR',
    message: 'Database authentication failed. Verify DB_USER and DB_PASSWORD in server/.env.',
  },
  ER_BAD_DB_ERROR: {
    statusCode: 503,
    code: 'DB_NOT_INITIALIZED',
    message: 'Database does not exist yet. Run database/schema.sql in MySQL first.',
  },
  ER_NO_SUCH_TABLE: {
    statusCode: 503,
    code: 'DB_TABLES_MISSING',
    message: 'Database tables are missing. Run database/schema.sql in MySQL first.',
  },
  ECONNREFUSED: {
    statusCode: 503,
    code: 'DB_UNAVAILABLE',
    message: 'Unable to reach MySQL server. Ensure MySQL 8.0+ is running.',
  },
};

/**
 * Centralised JSON error handler for Express.
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      ok: false,
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body.',
    });
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return res.status(401).json({
      ok: false,
      code: 'INVALID_TOKEN',
      message: 'Authentication token is invalid or expired.',
    });
  }

  const mappedMysql = err?.code ? MYSQL_ERROR_MAP[err.code] : undefined;
  if (mappedMysql) {
    return res.status(mappedMysql.statusCode).json({
      ok: false,
      code: mappedMysql.code,
      message: mappedMysql.message,
    });
  }

  const statusCode = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
  if (statusCode >= 500) {
    console.error('[MEDBRIDGE Error]', err);
  }

  return res.status(statusCode).json({
    ok: false,
    code: 'INTERNAL_ERROR',
    message: statusCode >= 500 ? 'An unexpected server error occurred.' : err.message,
  });
}
