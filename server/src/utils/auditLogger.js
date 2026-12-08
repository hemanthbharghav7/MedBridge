/**
 * Inserts a structured security/activity audit record into audit_logs.
 * Accepts either the shared pool or an active transaction connection.
 */
export async function logAuditEvent(
  executor,
  { userId = null, facilityId = null, action, entityType, entityId = null, details = null, req = null },
) {
  const ipAddress =
    req?.headers?.['x-forwarded-for']?.toString().split(',')[0].trim() ||
    req?.socket?.remoteAddress ||
    null;
  const userAgent = req?.headers?.['user-agent']?.toString().slice(0, 255) || null;

  await executor.query(
    `INSERT INTO audit_logs
       (user_id, facility_id, action, entity_type, entity_id, details_json, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      facilityId,
      action,
      entityType,
      entityId,
      details ? JSON.stringify(details) : null,
      ipAddress,
      userAgent,
    ],
  );
}
