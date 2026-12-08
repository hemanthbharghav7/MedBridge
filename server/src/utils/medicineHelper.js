export function normalizeMedicineName(name) {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function formatMedicineCode(id) {
  return `MB-MED-${String(id).padStart(4, '0')}`;
}

/**
 * Inserts or fetches a shared medicine record and ensures it has a canonical
 * cross-facility medicine_code (e.g. MB-MED-0001).
 */
export async function ensureMedicineWithCode(
  conn,
  {
    medicineName,
    genericName = null,
    category = null,
    dosageForm = null,
    strength = null,
    unit = 'units',
    defaultMinThreshold = 20,
    defaultMaxThreshold = 500,
  },
) {
  const normalizedName = normalizeMedicineName(medicineName);
  const [medInsert] = await conn.query(
    `INSERT INTO medicines
       (medicine_name, normalized_name, generic_name, category, dosage_form, strength, unit,
        default_min_threshold, default_max_threshold)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
    [
      medicineName.trim(),
      normalizedName,
      genericName,
      category,
      dosageForm,
      strength,
      unit,
      defaultMinThreshold,
      defaultMaxThreshold,
    ],
  );

  const medicineId = Number(medInsert.insertId);
  const medicineCode = formatMedicineCode(medicineId);

  await conn.query(
    `UPDATE medicines SET medicine_code = ? WHERE id = ? AND (medicine_code IS NULL OR medicine_code = '')`,
    [medicineCode, medicineId],
  );

  const [[row]] = await conn.query(
    'SELECT id, medicine_code, medicine_name FROM medicines WHERE id = ? LIMIT 1',
    [medicineId],
  );

  return {
    medicineId: Number(row.id),
    medicineCode: row.medicine_code || medicineCode,
    medicineName: row.medicine_name,
  };
}
