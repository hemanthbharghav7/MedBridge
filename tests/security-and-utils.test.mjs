import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET ||= 'medbridge-ci-test-secret-key-2026';

import { requireFacilityScope, requireRole } from '../server/src/middleware/auth.js';
import { errorHandler } from '../server/src/middleware/errorHandler.js';
import { haversineDistanceKm } from '../server/src/routes/networkRoutes.js';

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('requireFacilityScope enforces facility binding and blocks cross-facility spoofing', () => {
  let nextErr = null;
  requireFacilityScope({ user: { userId: 1, facilityId: null } }, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr?.statusCode, 403);
  assert.equal(nextErr?.code, 'FACILITY_REQUIRED');

  nextErr = null;
  requireFacilityScope(
    { user: { userId: 1, facilityId: 1 }, body: { facilityId: 2 } },
    {},
    (err) => {
      nextErr = err;
    },
  );
  assert.equal(nextErr?.statusCode, 403);
  assert.equal(nextErr?.code, 'FACILITY_MISMATCH');

  nextErr = 'not-called';
  const reqOk = { user: { userId: 1, facilityId: '5' }, body: { facilityId: 5 } };
  requireFacilityScope(reqOk, {}, (err) => {
    nextErr = err;
  });
  assert.equal(nextErr, undefined);
  assert.equal(reqOk.user.facilityId, 5);
});

test('requireRole blocks unauthorized roles and allows matching role', () => {
  const guard = requireRole('admin');
  let err = null;
  guard({ user: { role: 'facility_manager' } }, {}, (e) => {
    err = e;
  });
  assert.equal(err?.statusCode, 403);

  err = 'not-called';
  guard({ user: { role: 'admin' } }, {}, (e) => {
    err = e;
  });
  assert.equal(err, undefined);
});

test('errorHandler maps MySQL duplicate errors to 409 and hides 500 internals', () => {
  const dupRes = createMockRes();
  errorHandler({ code: 'ER_DUP_ENTRY' }, {}, dupRes, () => {});
  assert.equal(dupRes.statusCode, 409);
  assert.equal(dupRes.body.code, 'DUPLICATE_ENTRY');

  const internalRes = createMockRes();
  const origErr = console.error;
  console.error = () => {};
  try {
    errorHandler(new Error('sensitive internal stack info'), {}, internalRes, () => {});
  } finally {
    console.error = origErr;
  }
  assert.equal(internalRes.statusCode, 500);
  assert.equal(internalRes.body.message, 'An unexpected server error occurred.');
});

test('haversineDistanceKm calculates realistic distance between Bengaluru hubs', () => {
  const d = haversineDistanceKm(12.9716, 77.5162, 12.9077, 77.4822);
  assert.ok(d !== null && d > 5 && d < 12, `Expected ~8km, got ${d}`);
  assert.equal(haversineDistanceKm(null, 77.5, 12.9, 77.4), null);
});
