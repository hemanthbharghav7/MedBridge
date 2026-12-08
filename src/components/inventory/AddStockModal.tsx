import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Search, Pill, Plus, AlertCircle, Loader2, Upload, Download, CheckCircle2, Sparkles } from 'lucide-react';
import {
  addMedicineStock,
  bulkAddMedicineStock,
  fetchCatalogueMedicines,
  parseStockFileWithAi,
} from '../../services/inventoryService';
import { loadMedicineNames, searchMedicineNames } from '../../services/medicineService';
import {
  buildBatchStockSampleCsv,
  parseSpreadsheetStockFile,
  type BatchCsvRow,
} from '../../utils/csvStockParser';
import type { CatalogueMedicine } from '../../types/inventory';

interface AddStockModalProps {
  isOpen: boolean;
  token: string;
  initialMedicine?: {
    medicineId?: number;
    medicineName: string;
    unit?: string;
    minimumStockLevel?: number;
  } | null;
  onClose: () => void;
  onSuccess: () => void;
  onOpenRequestMedicine: () => void;
}

const UNIT_OPTIONS = ['units', 'tablets', 'capsules', 'strips', 'bottles', 'vials', 'ampoules', 'tubes', 'boxes'];

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const AddStockModal: React.FC<AddStockModalProps> = ({
  isOpen,
  token,
  initialMedicine,
  onClose,
  onSuccess,
  onOpenRequestMedicine,
}) => {
  const [catalogue, setCatalogue] = useState<CatalogueMedicine[]>([]);
  const [csvNames, setCsvNames] = useState<string[]>([]);
  const [isLoadingCatalogue, setIsLoadingCatalogue] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [selectedCatalogueId, setSelectedCatalogueId] = useState<number | null>(null);
  const [selectedMedicineName, setSelectedMedicineName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [strength, setStrength] = useState('');
  const [dosageForm, setDosageForm] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [batchNumber, setBatchNumber] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('units');
  const [expiryDate, setExpiryDate] = useState('');
  const [receivedDate, setReceivedDate] = useState(getTodayIso());
  const [supplierName, setSupplierName] = useState('');
  const [minThreshold, setMinThreshold] = useState('20');
  const [remarks, setRemarks] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [entryMode, setEntryMode] = useState<'single' | 'csv'>('single');
  const [csvRows, setCsvRows] = useState<BatchCsvRow[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [csvFileName, setCsvFileName] = useState<string>('');
  const [csvRawText, setCsvRawText] = useState<string>('');
  const [isAiParsing, setIsAiParsing] = useState(false);
  const [csvImportMsg, setCsvImportMsg] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setEntryMode('single');
    setCsvRows([]);
    setCsvErrors([]);
    setCsvFileName('');
    setCsvRawText('');
    setIsAiParsing(false);
    setCsvImportMsg(null);
    setBatchNumber('');
    setQuantity('');
    setExpiryDate('');
    setReceivedDate(getTodayIso());
    setSupplierName('');
    setRemarks('');

    if (initialMedicine) {
      setSelectedCatalogueId(initialMedicine.medicineId ?? null);
      setSelectedMedicineName(initialMedicine.medicineName);
      setSearchText(initialMedicine.medicineName);
      setUnit(initialMedicine.unit || 'units');
      setMinThreshold(String(initialMedicine.minimumStockLevel ?? 20));
    } else {
      setSelectedCatalogueId(null);
      setSelectedMedicineName('');
      setSearchText('');
      setGenericName('');
      setStrength('');
      setDosageForm('');
      setUnit('units');
      setMinThreshold('20');
    }

    let active = true;
    setIsLoadingCatalogue(true);
    Promise.all([
      fetchCatalogueMedicines(token),
      loadMedicineNames().catch(() => [] as string[]),
    ])
      .then(([catRes, csvList]) => {
        if (!active) return;
        if (catRes.ok && catRes.data) {
          setCatalogue(catRes.data.items);
        }
        setCsvNames(csvList);
      })
      .finally(() => {
        if (active) setIsLoadingCatalogue(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, initialMedicine, token]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const suggestions = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const mySqlMatches = catalogue
      .filter(
        (m) =>
          !q ||
          m.medicineName.toLowerCase().includes(q) ||
          (m.genericName && m.genericName.toLowerCase().includes(q)),
      )
      .slice(0, 8)
      .map((m) => ({
        key: `db-${m.id}`,
        id: m.id,
        medicineName: m.medicineName,
        genericName: m.genericName || '',
        strength: m.strength || '',
        dosageForm: m.dosageForm || '',
        unit: m.unit || 'units',
        minThreshold: m.defaultMinThreshold,
        subtitle: m.genericName || '',
      }));

    if (q.length < 2) return mySqlMatches;

    const existingNames = new Set(mySqlMatches.map((m) => m.medicineName.toLowerCase()));
    const csvMatches = searchMedicineNames(csvNames, q, 8)
      .filter((name) => !existingNames.has(name.toLowerCase()))
      .map((name) => ({
        key: `csv-${name}`,
        id: null,
        medicineName: name,
        genericName: '',
        strength: '',
        dosageForm: '',
        unit: 'units',
        minThreshold: 20,
        subtitle: '',
      }));

    return [...mySqlMatches, ...csvMatches].slice(0, 12);
  }, [searchText, catalogue, csvNames]);

  if (!isOpen) return null;

  const handleSelectSuggestion = (item: (typeof suggestions)[number]) => {
    setSelectedCatalogueId(item.id);
    setSelectedMedicineName(item.medicineName);
    setSearchText(item.medicineName);
    setGenericName(item.genericName);
    setStrength(item.strength);
    setDosageForm(item.dosageForm);
    setUnit(item.unit);
    setMinThreshold(String(item.minThreshold));
    setIsDropdownOpen(false);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedMedicineName.trim()) {
      setError('Please select a medicine from the list (or request a new medicine).');
      return;
    }
    if (!batchNumber.trim()) {
      setError('Batch number is required.');
      return;
    }
    const qtyNum = Number(quantity);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setError('Quantity must be a positive whole number.');
      return;
    }
    if (!expiryDate) {
      setError('Expiry date is required.');
      return;
    }
    if (!receivedDate) {
      setError('Received date is required.');
      return;
    }

    const minNum = Number(minThreshold);
    if (!Number.isInteger(minNum) || minNum < 0) {
      setError('Minimum stock level must be 0 or greater.');
      return;
    }

    setIsSubmitting(true);
    const res = await addMedicineStock(token, {
      medicineId: selectedCatalogueId,
      medicineName: selectedMedicineName.trim(),
      genericName: genericName.trim() || undefined,
      strength: strength.trim() || undefined,
      dosageForm: dosageForm.trim() || undefined,
      batchNumber: batchNumber.trim(),
      quantity: qtyNum,
      unit,
      expiryDate,
      receivedDate,
      supplierName: supplierName.trim() || undefined,
      minThreshold: minNum,
      remarks: remarks.trim() || undefined,
    });
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    onSuccess();
    onClose();
  };

  const handleDownloadSampleCsv = () => {
    const csv = buildBatchStockSampleCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'medbridge_stock_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const runAiRecovery = async (rawText: string) => {
    if (!rawText.trim()) return;
    setIsAiParsing(true);
    setError(null);
    const aiRes = await parseStockFileWithAi(token, rawText);
    setIsAiParsing(false);

    if (aiRes.ok && aiRes.data && aiRes.data.rows.length > 0) {
      setCsvRows(aiRes.data.rows);
      setCsvErrors([]);
      setCsvImportMsg(
        `${aiRes.data.usedAi ? 'AI recovered' : 'Smart parser recovered'} ${aiRes.data.rows.length} row(s) from your file.`,
      );
    }
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCsvImportMsg(null);
    setCsvFileName(file.name);
    const parsed = await parseSpreadsheetStockFile(file);
    setCsvRawText(parsed.rawText);
    setCsvRows(parsed.validRows);
    setCsvErrors(parsed.errors);

    if (parsed.validRows.length === 0 && parsed.rawText.trim().length > 0) {
      await runAiRecovery(parsed.rawText);
    }
  };

  const handleCsvImportSubmit = async () => {
    if (csvRows.length === 0) {
      setError('Upload a valid CSV or Excel file with at least one row to import.');
      return;
    }
    setError(null);
    setCsvImportMsg(null);
    setIsSubmitting(true);

    const res = await bulkAddMedicineStock(token, csvRows, csvFileName || 'upload');
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    onSuccess();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1628]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-stock-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 id="add-stock-title" className="font-display text-lg font-semibold text-[#0A1628]">
              Add Medicine Stock
            </h2>
            <p className="text-xs text-slate-500">
              Add a single batch or upload an Excel (.xlsx / .xls) or CSV file.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close Add Stock modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-2.5">
          <button
            type="button"
            onClick={() => {
              setEntryMode('single');
              setError(null);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              entryMode === 'single'
                ? 'bg-[#0A1628] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Single Entry
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryMode('csv');
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              entryMode === 'csv'
                ? 'bg-[#0F766E] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Excel / CSV
          </button>
        </div>

        {entryMode === 'csv' ? (
          <div className="space-y-4 overflow-y-auto px-6 py-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[#0A1628]">CSV Format</p>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#ECFDF5]"
                >
                  <Download className="h-3 w-3" />
                  Download Sample CSV
                </button>
              </div>
              <p className="text-slate-600">
                Required columns: <code className="font-mono text-[#0A1628]">medicine_name, quantity, expiry_date</code> (YYYY-MM-DD)
              </p>
              <p className="text-slate-500">
                Optional columns: <code className="font-mono">batch_number, unit, min_threshold, supplier_name</code>
              </p>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-slate-700">
{`medicine_name,quantity,expiry_date,batch_number,unit,min_threshold,supplier_name
Paracetamol 500mg Tablet,120,2027-08-30,BATCH-101,tablets,20,MedSupply`}
              </pre>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white p-5 text-center hover:border-[#0F766E] hover:bg-[#ECFDF5]/30 transition">
              <Upload className="h-6 w-6 text-[#0F766E]" />
              <span className="mt-2 text-xs font-semibold text-[#0A1628]">
                {isAiParsing
                  ? 'Reading messy file with AI...'
                  : csvFileName
                    ? `Selected: ${csvFileName}`
                    : 'Click to choose an Excel (.xlsx, .xls) or CSV (.csv) file'}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                Supports Excel &amp; CSV — messy columns are automatically recovered with AI
              </span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={handleCsvFileChange}
                className="hidden"
              />
            </label>

            {csvRows.length > 0 && (
              <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/40 p-3 text-xs">
                <p className="font-semibold text-[#0F766E]">
                  Ready to import {csvRows.length} valid row(s):
                </p>
                <div className="mt-2 max-h-36 overflow-y-auto space-y-1">
                  {csvRows.slice(0, 10).map((r, idx) => (
                    <div
                      key={`${r.batchNumber}-${idx}`}
                      className="flex items-center justify-between rounded bg-white px-2.5 py-1 text-[11px] text-slate-700 border border-slate-100"
                    >
                      <span className="font-medium truncate">{r.medicineName}</span>
                      <span className="shrink-0 font-mono text-slate-500">
                        {r.quantity} {r.unit} · {r.batchNumber} · {r.expiryDate}
                      </span>
                    </div>
                  ))}
                  {csvRows.length > 10 && (
                    <p className="text-[11px] text-slate-500">
                      ...and {csvRows.length - 10} more row(s)
                    </p>
                  )}
                </div>
              </div>
            )}

            {csvErrors.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">Some rows had issues:</p>
                  {csvRawText && (
                    <button
                      type="button"
                      disabled={isAiParsing}
                      onClick={() => void runAiRecovery(csvRawText)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A1628] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#13233E] disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3 text-[#6EE7B7]" />
                      {isAiParsing ? 'Recovering...' : 'Fix with AI'}
                    </button>
                  )}
                </div>
                {csvErrors.slice(0, 5).map((err, i) => (
                  <p key={i}>• {err}</p>
                ))}
              </div>
            )}

            {csvImportMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#0F766E]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{csvImportMsg}</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting || csvRows.length === 0}
                onClick={() => void handleCsvImportSubmit()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
              >
                {isSubmitting ? 'Importing...' : `Import ${csvRows.length} Batch(es)`}
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto px-6 py-5" noValidate>
          {/* Medicine Selector */}
          <div className="relative" ref={dropdownRef}>
            <div className="flex items-center justify-between">
              <label htmlFor="add-med-search" className="block text-xs font-semibold text-[#0A1628]">
                Medicine *
              </label>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRequestMedicine();
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] hover:text-[#115E59]"
              >
                <Plus className="h-3 w-3" />
                Not listed? Request medicine
              </button>
            </div>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="add-med-search"
                type="text"
                autoComplete="off"
                value={searchText}
                onFocus={() => setIsDropdownOpen(true)}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setSelectedCatalogueId(null);
                  setSelectedMedicineName('');
                  setIsDropdownOpen(true);
                }}
                placeholder="Search by medicine or generic name..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
              {isLoadingCatalogue && (
                <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#0F766E]" />
              )}
            </div>

            {selectedMedicineName && (
              <p className="mt-1 text-[11px] font-medium text-[#0F766E]">
                Selected: {selectedMedicineName}
              </p>
            )}

            {isDropdownOpen && (
              <div className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                {suggestions.length > 0 ? (
                  suggestions.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs text-[#0A1628] hover:bg-[#ECFDF5]"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Pill className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                        <span className="truncate font-medium">{item.medicineName}</span>
                      </span>
                      {item.subtitle && (
                        <span className="shrink-0 text-[10px] text-slate-500">
                          {item.subtitle}
                        </span>
                      )}
                    </button>
                  ))
                ) : (
                  <div className="px-3.5 py-2.5 text-xs text-slate-500">
                    No matching medicine found. Use &ldquo;Request medicine&rdquo; above if unavailable.
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="add-batch-num" className="block text-xs font-semibold text-[#0A1628]">
                Batch Number *
              </label>
              <input
                id="add-batch-num"
                type="text"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="e.g. BATCH-2026-01"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>

            <div>
              <label htmlFor="add-supplier" className="block text-xs font-semibold text-[#0A1628]">
                Supplier <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="add-supplier"
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="e.g. MedSupply Distributors"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="add-qty" className="block text-xs font-semibold text-[#0A1628]">
                Quantity *
              </label>
              <input
                id="add-qty"
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 200"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>

            <div>
              <label htmlFor="add-unit" className="block text-xs font-semibold text-[#0A1628]">
                Unit *
              </label>
              <select
                id="add-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="add-min-level" className="block text-xs font-semibold text-[#0A1628]">
                Min Stock Level
              </label>
              <input
                id="add-min-level"
                type="number"
                min={0}
                step={1}
                value={minThreshold}
                onChange={(e) => setMinThreshold(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="add-expiry" className="block text-xs font-semibold text-[#0A1628]">
                Expiry Date *
              </label>
              <input
                id="add-expiry"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>

            <div>
              <label htmlFor="add-received" className="block text-xs font-semibold text-[#0A1628]">
                Received Date *
              </label>
              <input
                id="add-received"
                type="date"
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
              />
            </div>
          </div>

          {/* Optional Metadata */}
          {!selectedCatalogueId && selectedMedicineName && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600">
                  Generic Name
                </label>
                <input
                  type="text"
                  value={genericName}
                  onChange={(e) => setGenericName(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">Strength</label>
                <input
                  type="text"
                  value={strength}
                  onChange={(e) => setStrength(e.target.value)}
                  placeholder="e.g. 500mg"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">Dosage Form</label>
                <input
                  type="text"
                  value={dosageForm}
                  onChange={(e) => setDosageForm(e.target.value)}
                  placeholder="e.g. Tablet"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="add-remarks" className="block text-xs font-semibold text-[#0A1628]">
              Remarks <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="add-remarks"
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Invoice / delivery note"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0A1628] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#D1FAE5]"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
            >
              {isSubmitting ? 'Saving Batch...' : 'Add Medicine Stock'}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};
