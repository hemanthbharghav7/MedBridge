import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { formatMedicineCode, normalizeMedicineName } from '../server/src/utils/medicineHelper.js';
import { signAuthToken } from '../server/src/middleware/auth.js';
import app from '../server/src/index.js';

test('medicineHelper formats shared cross-facility codes and normalizes names', () => {
  assert.equal(formatMedicineCode(1), 'MB-MED-0001');
  assert.equal(formatMedicineCode(42), 'MB-MED-0042');
  assert.equal(normalizeMedicineName('  Paracetamol   500mg  Tablet '), 'paracetamol 500mg tablet');
});

test('Express API sets security headers and enforces auth + role isolation', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Helmet security header check on /api/health
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.ok(healthJson.routes.includes('admin'));

    // 2. Unauthenticated requests are rejected with 401
    const unauthInv = await fetch(`${baseUrl}/api/inventory`);
    assert.equal(unauthInv.status, 401);

    const unauthAdmin = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(unauthAdmin.status, 401);

    // 3. Facility Manager token cannot access Admin endpoints (403 Forbidden)
    const managerToken = signAuthToken({
      id: 999,
      facilityId: 1,
      role: 'facility_manager',
      email: 'manager@test.local',
      fullName: 'Test Manager',
    });
    const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${managerToken}` },
    });
    assert.equal(forbiddenAdmin.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
