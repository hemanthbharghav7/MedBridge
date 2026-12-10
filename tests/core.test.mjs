import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.JWT_SECRET ||= 'medbridge-ci-test-secret-key-2026';

import { formatMedicineCode, normalizeMedicineName } from '../server/src/utils/medicineHelper.js';
import { signAuthToken } from '../server/src/middleware/auth.js';
import { AppError } from '../server/src/middleware/errorHandler.js';
import pool from '../server/src/config/db.js';
import app from '../server/src/index.js';

test('medicineHelper formats shared cross-facility codes and normalizes names', () => {
  assert.equal(formatMedicineCode(1), 'MB-MED-0001');
  assert.equal(formatMedicineCode(42), 'MB-MED-0042');
  assert.equal(normalizeMedicineName('  Paracetamol   500mg  Tablet '), 'paracetamol 500mg tablet');
});

test('AppError preserves HTTP status code and machine-readable error code', () => {
  const err = new AppError(422, 'CUSTOM_ERR', 'Validation failed', { field: 'quantity' });
  assert.equal(err.statusCode, 422);
  assert.equal(err.code, 'CUSTOM_ERR');
  assert.equal(err.message, 'Validation failed');
  assert.deepEqual(err.details, { field: 'quantity' });
});

test('Express API enforces security headers, auth, role isolation, and input validation', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Helmet security header check + /api/health
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.ok(healthJson.routes.includes('admin'));
    assert.ok(healthJson.routes.includes('transfers'));

    // 2. Unknown route returns uniform 404 JSON without stack trace
    const notFoundRes = await fetch(`${baseUrl}/api/non-existent-endpoint`);
    assert.equal(notFoundRes.status, 404);
    const notFoundJson = await notFoundRes.json();
    assert.equal(notFoundJson.ok, false);
    assert.equal(notFoundJson.code, 'NOT_FOUND');

    // 3. Unauthenticated & invalid-token requests are rejected with 401
    for (const protectedPath of [
      '/api/inventory',
      '/api/transfers',
      '/api/notifications',
      '/api/settings',
      '/api/admin/overview',
    ]) {
      const res = await fetch(`${baseUrl}${protectedPath}`);
      assert.equal(res.status, 401, `${protectedPath} should require auth`);
    }

    const badJwtRes = await fetch(`${baseUrl}/api/inventory`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    assert.equal(badJwtRes.status, 401);

    // 4. Cross-role isolation (403 Forbidden)
    const managerToken = signAuthToken({
      id: 999,
      facilityId: 1,
      role: 'facility_manager',
      email: 'manager@test.local',
      fullName: 'Test Manager',
    });
    const adminToken = signAuthToken({
      id: 998,
      facilityId: null,
      role: 'admin',
      email: 'admin@test.local',
      fullName: 'Test Admin',
    });

    const mgrOnAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${managerToken}` },
    });
    assert.equal(mgrOnAdmin.status, 403);

    const adminOnFacility = await fetch(`${baseUrl}/api/inventory`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminOnFacility.status, 403);

    // 5. Cross-facility spoofing is blocked (403 FACILITY_MISMATCH)
    const spoofRes = await fetch(`${baseUrl}/api/inventory?facilityId=999`, {
      headers: { Authorization: `Bearer ${managerToken}` },
    });
    assert.equal(spoofRes.status, 403);

    // 6. Input validation rejects malformed payloads cleanly (400)
    const badBulk = await fetch(`${baseUrl}/api/inventory/stock/bulk-add`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${managerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows: [] }),
    });
    assert.equal(badBulk.status, 400);

    const badAsk = await fetch(`${baseUrl}/api/ai/ask`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${managerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '' }),
    });
    assert.equal(badAsk.status, 400);

    const badAdminCentre = await fetch(`${baseUrl}/api/admin/centres/abc`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(badAdminCentre.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
});
