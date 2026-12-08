export interface StockEntry {
  id: string;
  medicineName: string;
  quantity: number;
  expiryDate: string; // YYYY-MM-DD
  source: 'catalogue' | 'manual' | 'csv';
}

export interface CsvParseResult {
  validRows: StockEntry[];
  errors: string[];
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Validates expiry date in YYYY-MM-DD format and ensures it is not in the past.
 */
export function validateExpiryDate(dateStr: string): string | null {
  const trimmed = dateStr.trim();
  if (!trimmed) return 'Expiry date is required.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return 'Use YYYY-MM-DD format (e.g. 2027-06-30).';
  }

  const [y, m, d] = trimmed.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return 'Enter a valid calendar date.';
  }

  if (trimmed < getTodayIsoDate()) {
    return 'Expiry date cannot be in the past.';
  }

  return null;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses an uploaded facility stock CSV expecting pattern:
 * medicine_name,quantity,expiry_date
 */
export function parseStockCsv(content: string): CsvParseResult {
  const rawLines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { validRows: [], errors: ['Uploaded CSV file is empty.'] };
  }

  const firstCells = splitCsvLine(rawLines[0]).map((c) =>
    c.toLowerCase().replace(/[\s_-]+/g, ''),
  );

  // Detect header row if present
  let startIndex = 0;
  let nameIdx = 0;
  let qtyIdx = 1;
  let expIdx = 2;

  const hasHeader =
    firstCells.some((c) => c.includes('medicine') || c === 'name') &&
    firstCells.some((c) => c.includes('qty') || c.includes('quantity')) &&
    firstCells.some((c) => c.includes('exp'));

  if (hasHeader) {
    startIndex = 1;
    nameIdx = firstCells.findIndex((c) => c.includes('medicine') || c === 'name');
    qtyIdx = firstCells.findIndex((c) => c.includes('qty') || c.includes('quantity'));
    expIdx = firstCells.findIndex((c) => c.includes('exp'));
  }

  const validRows: StockEntry[] = [];
  const errors: string[] = [];

  for (let i = startIndex; i < rawLines.length; i += 1) {
    const rowNumber = i + 1;
    const cells = splitCsvLine(rawLines[i]);
    const medicineName = (cells[nameIdx] || '').trim();
    const rawQty = (cells[qtyIdx] || '').trim();
    const expiryDate = (cells[expIdx] || '').trim();

    if (!medicineName) {
      errors.push(`Row ${rowNumber}: Missing medicine name.`);
      continue;
    }

    const quantity = Number(rawQty);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      errors.push(`Row ${rowNumber} (${medicineName}): Quantity must be a positive whole number.`);
      continue;
    }

    const dateErr = validateExpiryDate(expiryDate);
    if (dateErr) {
      errors.push(`Row ${rowNumber} (${medicineName}): ${dateErr}`);
      continue;
    }

    validRows.push({
      id: `csv-${rowNumber}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      medicineName,
      quantity,
      expiryDate,
      source: 'csv',
    });
  }

  return { validRows, errors };
}

export function buildSampleStockCsv(): string {
  return [
    'medicine_name,quantity,expiry_date',
    'Augmentin 625 Duo Tablet,120,2027-08-30',
    'Paracetamol 500mg Tablet,350,2027-11-15',
    'Azithral 500 Tablet,80,2027-05-20',
  ].join('\n');
}

export function serializeStockToCsv(items: StockEntry[]): string {
  const escape = (val: string) =>
    val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;

  const lines = ['medicine_name,quantity,expiry_date'];
  for (const item of items) {
    lines.push(`${escape(item.medicineName)},${item.quantity},${item.expiryDate}`);
  }
  return lines.join('\n');
}

export interface BatchCsvRow {
  medicineName: string;
  quantity: number;
  expiryDate: string;
  batchNumber: string;
  unit: string;
  minThreshold: number;
  supplierName?: string;
}

export function parseBatchStockCsv(content: string): {
  validRows: BatchCsvRow[];
  errors: string[];
} {
  const rawLines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { validRows: [], errors: ['Uploaded CSV file is empty.'] };
  }

  const firstCells = splitCsvLine(rawLines[0]).map((c) =>
    c.toLowerCase().replace(/[\s_-]+/g, ''),
  );

  let startIndex = 0;
  let nameIdx = 0;
  let qtyIdx = 1;
  let expIdx = 2;
  let batchIdx = 3;
  let unitIdx = 4;
  let minIdx = 5;
  let supplierIdx = 6;

  const hasHeader =
    firstCells.some((c) => c.includes('medicine') || c === 'name') &&
    firstCells.some((c) => c.includes('qty') || c.includes('quantity')) &&
    firstCells.some((c) => c.includes('exp'));

  if (hasHeader) {
    startIndex = 1;
    nameIdx = firstCells.findIndex((c) => c.includes('medicine') || c === 'name');
    qtyIdx = firstCells.findIndex((c) => c.includes('qty') || c.includes('quantity'));
    expIdx = firstCells.findIndex((c) => c.includes('exp'));
    batchIdx = firstCells.findIndex((c) => c.includes('batch'));
    unitIdx = firstCells.findIndex((c) => c === 'unit' || c.includes('units'));
    minIdx = firstCells.findIndex((c) => c.includes('min') || c.includes('threshold'));
    supplierIdx = firstCells.findIndex((c) => c.includes('supplier'));
  }

  const validRows: BatchCsvRow[] = [];
  const errors: string[] = [];
  const stamp = Date.now().toString().slice(-5);

  for (let i = startIndex; i < rawLines.length; i += 1) {
    const rowNumber = i + 1;
    const cells = splitCsvLine(rawLines[i]);
    const medicineName = (cells[nameIdx] || '').trim();
    const rawQty = (cells[qtyIdx] || '').trim();
    const expiryDate = (cells[expIdx] || '').trim();

    if (!medicineName) {
      errors.push(`Row ${rowNumber}: Missing medicine name.`);
      continue;
    }

    const quantity = Number(rawQty);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      errors.push(`Row ${rowNumber} (${medicineName}): Quantity must be a positive whole number.`);
      continue;
    }

    const dateErr = validateExpiryDate(expiryDate);
    if (dateErr) {
      errors.push(`Row ${rowNumber} (${medicineName}): ${dateErr}`);
      continue;
    }

    const rawBatch = batchIdx >= 0 ? (cells[batchIdx] || '').trim() : '';
    const rawUnit = unitIdx >= 0 ? (cells[unitIdx] || '').trim() : '';
    const rawMin = minIdx >= 0 ? (cells[minIdx] || '').trim() : '';
    const rawSupplier = supplierIdx >= 0 ? (cells[supplierIdx] || '').trim() : '';

    const minNum = rawMin ? Number(rawMin) : 20;
    const minThreshold = Number.isInteger(minNum) && minNum >= 0 ? minNum : 20;

    validRows.push({
      medicineName,
      quantity,
      expiryDate,
      batchNumber: rawBatch || `CSV-${stamp}-${rowNumber}`,
      unit: rawUnit || 'units',
      minThreshold,
      supplierName: rawSupplier || undefined,
    });
  }

  return { validRows, errors };
}

export function buildBatchStockSampleCsv(): string {
  return [
    'medicine_name,quantity,expiry_date,batch_number,unit,min_threshold,supplier_name',
    'Paracetamol 500mg Tablet,120,2027-08-30,BATCH-101,tablets,20,MedSupply',
    'Azithral 500 Tablet,80,2027-05-20,BATCH-102,tablets,15,PharmaCare',
  ].join('\n');
}

function normalizeSpreadsheetDate(raw: unknown, xlsxLib?: typeof import('xlsx')): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 90000 && xlsxLib) {
    // Excel serial date number
    const parsed = xlsxLib.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  const str = String(raw ?? '').trim();
  if (!str) return '';

  // Already YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    const year = dmyMatch[3];
    // Assume DD/MM/YYYY unless second part > 12 (MM/DD/YYYY)
    const day = p2 > 12 ? p2 : p1;
    const month = p2 > 12 ? p1 : p2;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  const jsDate = new Date(str);
  if (!Number.isNaN(jsDate.getTime())) {
    const y = jsDate.getFullYear();
    const m = String(jsDate.getMonth() + 1).padStart(2, '0');
    const d = String(jsDate.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return str;
}

function parseRowsMatrix(matrix: unknown[][], xlsxLib?: typeof import('xlsx')): {
  validRows: BatchCsvRow[];
  errors: string[];
  rawText: string;
} {
  const nonEmptyRows = matrix
    .map((r) => (Array.isArray(r) ? r.map((c) => (c === null || c === undefined ? '' : c)) : []))
    .filter((r) => r.some((c) => String(c).trim() !== ''));

  const rawText = nonEmptyRows
    .map((r) => r.map((c) => String(c).trim()).join(', '))
    .join('\n');

  if (nonEmptyRows.length === 0) {
    return { validRows: [], errors: ['Uploaded file is empty.'], rawText: '' };
  }

  const firstCells = nonEmptyRows[0].map((c) =>
    String(c).toLowerCase().replace(/[\s_-]+/g, ''),
  );

  let startIndex = 0;
  let nameIdx = 0;
  let qtyIdx = 1;
  let expIdx = 2;
  let batchIdx = 3;
  let unitIdx = 4;
  let minIdx = 5;
  let supplierIdx = 6;

  const hasHeader =
    firstCells.some(
      (c) => c.includes('medicine') || c.includes('item') || c.includes('drug') || c.includes('product') || c === 'name',
    ) &&
    firstCells.some((c) => c.includes('qty') || c.includes('quantity') || c.includes('stock') || c.includes('count'));

  if (hasHeader) {
    startIndex = 1;
    const foundName = firstCells.findIndex(
      (c) => c.includes('medicine') || c.includes('item') || c.includes('drug') || c.includes('product') || c === 'name',
    );
    const foundQty = firstCells.findIndex(
      (c) => c.includes('qty') || c.includes('quantity') || c.includes('stock') || c.includes('count'),
    );
    const foundExp = firstCells.findIndex((c) => c.includes('exp') || c.includes('valid'));
    const foundBatch = firstCells.findIndex((c) => c.includes('batch') || c.includes('lot'));
    const foundUnit = firstCells.findIndex((c) => c === 'unit' || c.includes('units') || c.includes('uom'));
    const foundMin = firstCells.findIndex((c) => c.includes('min') || c.includes('threshold') || c.includes('reorder'));
    const foundSupplier = firstCells.findIndex((c) => c.includes('supplier') || c.includes('vendor'));

    if (foundName >= 0) nameIdx = foundName;
    if (foundQty >= 0) qtyIdx = foundQty;
    if (foundExp >= 0) expIdx = foundExp;
    batchIdx = foundBatch;
    unitIdx = foundUnit;
    minIdx = foundMin;
    supplierIdx = foundSupplier;
  }

  const validRows: BatchCsvRow[] = [];
  const errors: string[] = [];
  const stamp = Date.now().toString().slice(-5);

  for (let i = startIndex; i < nonEmptyRows.length; i += 1) {
    const rowNumber = i + 1;
    const cells = nonEmptyRows[i];
    const medicineName = String(cells[nameIdx] ?? '').trim();
    const rawQty = String(cells[qtyIdx] ?? '').trim();
    const expiryDate = normalizeSpreadsheetDate(cells[expIdx], xlsxLib);

    if (!medicineName) {
      errors.push(`Row ${rowNumber}: Missing medicine name.`);
      continue;
    }

    const quantity = Number(rawQty);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      errors.push(`Row ${rowNumber} (${medicineName}): Quantity must be a positive whole number.`);
      continue;
    }

    const dateErr = validateExpiryDate(expiryDate);
    if (dateErr) {
      errors.push(`Row ${rowNumber} (${medicineName}): ${dateErr}`);
      continue;
    }

    const rawBatch = batchIdx >= 0 ? String(cells[batchIdx] ?? '').trim() : '';
    const rawUnit = unitIdx >= 0 ? String(cells[unitIdx] ?? '').trim() : '';
    const rawMin = minIdx >= 0 ? String(cells[minIdx] ?? '').trim() : '';
    const rawSupplier = supplierIdx >= 0 ? String(cells[supplierIdx] ?? '').trim() : '';

    const minNum = rawMin ? Number(rawMin) : 20;
    const minThreshold = Number.isInteger(minNum) && minNum >= 0 ? minNum : 20;

    validRows.push({
      medicineName,
      quantity,
      expiryDate,
      batchNumber: rawBatch || `IMP-${stamp}-${rowNumber}`,
      unit: rawUnit || 'units',
      minThreshold,
      supplierName: rawSupplier || undefined,
    });
  }

  return { validRows, errors, rawText };
}

/**
 * Parses an uploaded .csv, .xlsx, or .xls spreadsheet into validated stock rows
 * plus a plain-text representation for optional AI recovery.
 */
export async function parseSpreadsheetStockFile(file: File): Promise<{
  validRows: BatchCsvRow[];
  errors: string[];
  rawText: string;
}> {
  const lower = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const looksLikeZip = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || looksLikeZip) {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return { validRows: [], errors: ['Excel workbook has no sheets.'], rawText: '' };
    }
    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
    });
    return parseRowsMatrix(matrix, XLSX);
  }

  const text = new TextDecoder('utf-8').decode(bytes);
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => splitCsvLine(l));
  return parseRowsMatrix(lines);
}
