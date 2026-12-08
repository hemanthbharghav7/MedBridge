import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  PackagePlus,
  Pill,
  Plus,
  Search,
  Trash2,
  Upload,
  AlertCircle,
} from 'lucide-react';
import { MedBridgeLogo } from '../components/MedBridgeLogo';
import { useFacilitySession } from '../context/FacilitySessionContext';
import { loadMedicineNames, searchMedicineNames } from '../services/medicineService';
import { submitInitialStock } from '../services/authService';
import {
  buildSampleStockCsv,
  getTodayIsoDate,
  parseStockCsv,
  serializeStockToCsv,
  validateExpiryDate,
  type StockEntry,
} from '../utils/csvStockParser';

interface OnboardingLocationState {
  facilityName?: string;
  city?: string;
  stateName?: string;
  pinCode?: string;
  previewMode?: boolean;
}

export const InitialStockPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { token, facility, isAuthenticated } = useFacilitySession();
  const state = (location.state as OnboardingLocationState | null) || {};
  const facilityLabel = state.facilityName || facility?.name || 'Your Healthcare Facility';
  const facilityCity = state.city || facility?.city;
  const facilityState = state.stateName || facility?.state;
  const facilityPin = state.pinCode || facility?.pinCode;

  // Medicine catalogue state
  const [catalogueNames, setCatalogueNames] = useState<string[]>([]);
  const [catalogueStatus, setCatalogueStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  // Single-entry form state
  const [medicineName, setMedicineName] = useState('');
  const [selectedSource, setSelectedSource] = useState<'catalogue' | 'manual'>('manual');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [quantity, setQuantity] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [entryErrors, setEntryErrors] = useState<{
    medicineName?: string;
    quantity?: string;
    expiryDate?: string;
  }>({});

  // Stock list + CSV upload state
  const [stockItems, setStockItems] = useState<StockEntry[]>([]);
  const [csvFeedback, setCsvFeedback] = useState<{
    loadedCount: number;
    errors: string[];
  } | null>(null);
  const [submitStatus, setSubmitStatus] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const skipNextFilterRef = useRef(false);

  // Load medicine names from CSV in background
  useEffect(() => {
    let active = true;
    loadMedicineNames()
      .then((names) => {
        if (!active) return;
        setCatalogueNames(names);
        setCatalogueStatus('ready');
      })
      .catch(() => {
        if (!active) return;
        setCatalogueStatus('error');
      });
    return () => {
      active = false;
    };
  }, []);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  // Filter medicine suggestions as user types
  useEffect(() => {
    if (skipNextFilterRef.current) {
      skipNextFilterRef.current = false;
      return;
    }

    const trimmed = medicineName.trim();
    if (trimmed.length < 2 || catalogueStatus !== 'ready') {
      setSuggestions([]);
      return;
    }

    const matches = searchMedicineNames(catalogueNames, trimmed, 10);
    setSuggestions(matches);
    setIsDropdownOpen(true);
  }, [medicineName, catalogueNames, catalogueStatus]);

  const handleSelectCatalogueName = (name: string) => {
    skipNextFilterRef.current = true;
    setMedicineName(name);
    setSelectedSource('catalogue');
    setSuggestions([]);
    setIsDropdownOpen(false);
    setEntryErrors((prev) => ({ ...prev, medicineName: undefined }));
  };

  const handleUseManualEntry = () => {
    setSelectedSource('manual');
    setIsDropdownOpen(false);
    setEntryErrors((prev) => ({ ...prev, medicineName: undefined }));
  };

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus(null);

    const nextErrors: {
      medicineName?: string;
      quantity?: string;
      expiryDate?: string;
    } = {};

    const cleanName = medicineName.trim();
    if (cleanName.length < 2) {
      nextErrors.medicineName = 'Enter a medicine name (include mg/strength if applicable).';
    }

    const qtyNum = Number(quantity);
    if (!quantity.trim() || !Number.isInteger(qtyNum) || qtyNum <= 0) {
      nextErrors.quantity = 'Enter a positive whole number quantity.';
    }

    const dateErr = validateExpiryDate(expiryDate);
    if (dateErr) {
      nextErrors.expiryDate = dateErr;
    }

    if (Object.keys(nextErrors).length > 0) {
      setEntryErrors(nextErrors);
      return;
    }

    setEntryErrors({});
    setStockItems((prev) => [
      {
        id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        medicineName: cleanName,
        quantity: qtyNum,
        expiryDate,
        source: selectedSource,
      },
      ...prev,
    ]);

    skipNextFilterRef.current = true;
    setMedicineName('');
    setSelectedSource('manual');
    setQuantity('');
    setExpiryDate('');
    setSuggestions([]);
    setIsDropdownOpen(false);
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitStatus(null);

    const text = await file.text();
    const { validRows, errors } = parseStockCsv(text);

    if (validRows.length > 0) {
      setStockItems((prev) => [...validRows, ...prev]);
    }

    setCsvFeedback({
      loadedCount: validRows.length,
      errors,
    });

    // Allow re-uploading the same file if corrected
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const downloadCsvFile = (filename: string, csvContent: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSaveStock = async () => {
    setSubmitStatus(null);
    if (stockItems.length === 0) {
      setSubmitStatus({
        type: 'error',
        text: 'Add at least one medicine entry or upload a CSV file first, or click "Skip for now".',
      });
      return;
    }

    setIsSubmitting(true);
    const payload = stockItems.map((item) => ({
      medicineName: item.medicineName,
      quantity: item.quantity,
      expiryDate: item.expiryDate,
    }));

    const result = await submitInitialStock(facilityLabel, payload, token);
    setIsSubmitting(false);

    if (result.ok) {
      navigate('/app', { replace: true });
      return;
    }

    setSubmitStatus({
      type: result.code === 'BACKEND_NOT_CONFIGURED' ? 'info' : 'error',
      text:
        result.code === 'BACKEND_NOT_CONFIGURED'
          ? `Prepared ${stockItems.length} medicine stock record(s) cleanly. Backend API endpoint (VITE_API_BASE_URL) is not connected yet, so you can download the prepared CSV below.`
          : result.message,
    });
  };

  return (
    <div className="min-h-screen bg-[#F6F7F8] text-[#0A1628]">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="MEDBRIDGE Home">
            <MedBridgeLogo variant="dark" size="md" />
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#0F766E] sm:inline-block">
              Step 2 of 2 · Existing Medicine Stock
            </span>
            <Link
              to="/signup"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0A1628]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign Up
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {/* Heading & Facility Summary */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#0F766E]">
              <Building2 className="h-3.5 w-3.5" />
              <span>{facilityLabel}</span>
              {facilityCity && facilityState && (
                <span className="text-[#115E59]">
                  · {facilityCity}, {facilityState}
                  {facilityPin ? ` (${facilityPin})` : ''}
                </span>
              )}
            </div>
            <h1 className="mt-3 text-3xl font-medium text-[#0A1628] sm:text-4xl">
              Add Existing Medicine Stock
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              Record your facility&apos;s current medicine inventory by searching the medicine
              catalogue, typing a medicine manually, or uploading a CSV file.
            </p>
          </div>

          <Link
            to={isAuthenticated ? '/app' : '/workspace-status'}
            state={isAuthenticated ? undefined : { role: 'facility_manager', mode: 'signup' }}
            className="text-xs font-semibold text-slate-500 underline underline-offset-4 transition-colors hover:text-[#0A1628]"
          >
            Skip for now
          </Link>
        </div>

        {state.previewMode && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs leading-relaxed text-[#115E59]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
            <span>
              <strong>Preview Flow:</strong> Your sign-up form validated cleanly. Because the backend
              API (`VITE_API_BASE_URL`) is not connected yet, you can test adding/uploading initial
              stock here and export the prepared CSV.
            </span>
          </div>
        )}

        {/* Upfront Required Pattern Banner */}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <p className="font-display text-xs font-bold tracking-wider text-[#0F766E] uppercase">
                Expected Data Pattern (Manual &amp; CSV Upload)
              </p>
              <p className="mt-1 text-sm text-[#0A1628]">
                Provide only these <strong>3 fields</strong>—manufacturer details are not needed
                (keep strength/mg inside the medicine name):
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 font-mono font-medium text-[#0A1628]">
                  1. medicine_name <span className="text-slate-500">(e.g. Allegra 120mg Tablet)</span>
                </span>
                <span className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 font-mono font-medium text-[#0A1628]">
                  2. quantity <span className="text-slate-500">(e.g. 120)</span>
                </span>
                <span className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 font-mono font-medium text-[#0A1628]">
                  3. expiry_date <span className="text-slate-500">(YYYY-MM-DD, e.g. 2027-08-30)</span>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => downloadCsvFile('medbridge-sample-stock.csv', buildSampleStockCsv())}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0A1628] transition-colors hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-[#0F766E]" />
              Download Sample CSV
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Add Entry Form + CSV Upload */}
          <div className="space-y-6 lg:col-span-5">
            {/* Single Medicine Form */}
            <form
              onSubmit={handleAddEntry}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              noValidate
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[#0A1628]">
                  Add Medicine Entry
                </h2>
                <span className="text-[11px] font-medium text-slate-500">
                  {catalogueStatus === 'loading' && 'Loading catalogue...'}
                  {catalogueStatus === 'ready' &&
                    `${catalogueNames.length.toLocaleString()} names loaded`}
                  {catalogueStatus === 'error' && 'Manual entry ready'}
                </span>
              </div>

              <div className="mt-5 space-y-4">
                {/* Medicine Name (Fetch + Manual fallback) */}
                <div className="relative" ref={searchContainerRef}>
                  <label
                    htmlFor="medicine-name"
                    className="block text-sm font-medium text-[#0A1628]"
                  >
                    Medicine Name{' '}
                    <span className="font-normal text-slate-500">(include mg / strength)</span>
                  </label>
                  <div className="relative mt-1.5">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="medicine-name"
                      type="text"
                      autoComplete="off"
                      value={medicineName}
                      onFocus={() => {
                        if (medicineName.trim().length >= 2 && catalogueStatus === 'ready') {
                          setIsDropdownOpen(true);
                        }
                      }}
                      onChange={(e) => {
                        skipNextFilterRef.current = false;
                        setMedicineName(e.target.value);
                        setSelectedSource('manual');
                        if (entryErrors.medicineName) {
                          setEntryErrors((prev) => ({ ...prev, medicineName: undefined }));
                        }
                      }}
                      placeholder="Search e.g. Augmentin 625 or type manually"
                      className={`w-full rounded-lg border bg-white py-2.5 pl-10 pr-10 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        entryErrors.medicineName
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                    {catalogueStatus === 'loading' && (
                      <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#0F766E]" />
                    )}
                  </div>
                  {entryErrors.medicineName && (
                    <p className="mt-1 text-xs text-red-600">{entryErrors.medicineName}</p>
                  )}

                  {/* Autocomplete Dropdown + Manual Entry Option */}
                  {isDropdownOpen && medicineName.trim().length >= 2 && (
                    <div className="absolute z-20 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                      {suggestions.length > 0 ? (
                        <ul>
                          {suggestions.map((name) => (
                            <li key={name}>
                              <button
                                type="button"
                                onClick={() => handleSelectCatalogueName(name)}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-[#0A1628] transition-colors hover:bg-[#ECFDF5]"
                              >
                                <Pill className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                                <span>{name}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="px-3.5 py-2 text-xs text-slate-500">
                          Not found in fetched list.
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleUseManualEntry}
                        className="flex w-full items-center gap-2 border-t border-slate-100 px-3.5 py-2 text-left text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#ECFDF5]"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" />
                        <span>Use &ldquo;{medicineName.trim()}&rdquo; as manual entry</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Quantity & Expiry Date */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="medicine-qty"
                      className="block text-sm font-medium text-[#0A1628]"
                    >
                      Quantity
                    </label>
                    <input
                      id="medicine-qty"
                      type="number"
                      min={1}
                      step={1}
                      value={quantity}
                      onChange={(e) => {
                        setQuantity(e.target.value);
                        if (entryErrors.quantity) {
                          setEntryErrors((prev) => ({ ...prev, quantity: undefined }));
                        }
                      }}
                      placeholder="e.g. 120"
                      className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#0A1628] placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        entryErrors.quantity
                          ? 'border-red-400 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                      }`}
                    />
                    {entryErrors.quantity && (
                      <p className="mt-1 text-xs text-red-600">{entryErrors.quantity}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="medicine-expiry"
                      className="block text-sm font-medium text-[#0A1628]"
                    >
                      Expiry Date
                    </label>
                    <div className="relative mt-1.5">
                      <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="medicine-expiry"
                        type="date"
                        min={getTodayIsoDate()}
                        value={expiryDate}
                        onChange={(e) => {
                          setExpiryDate(e.target.value);
                          if (entryErrors.expiryDate) {
                            setEntryErrors((prev) => ({ ...prev, expiryDate: undefined }));
                          }
                        }}
                        className={`w-full rounded-lg border bg-white py-2.5 pl-9 pr-3 text-sm text-[#0A1628] focus:outline-none focus:ring-2 ${
                          entryErrors.expiryDate
                            ? 'border-red-400 focus:ring-red-200'
                            : 'border-slate-300 focus:border-[#0F766E] focus:ring-[#D1FAE5]'
                        }`}
                      />
                    </div>
                    {entryErrors.expiryDate && (
                      <p className="mt-1 text-xs text-red-600">{entryErrors.expiryDate}</p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A1628] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#13233E]"
                >
                  <Plus className="h-4 w-4" />
                  Add to Existing Stock
                </button>
              </div>
            </form>

            {/* CSV Upload Box */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
                  <FileSpreadsheet className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-[#0A1628]">
                    Upload Stock CSV
                  </h2>
                  <p className="text-xs text-slate-500">
                    Columns: <span className="font-mono">medicine_name,quantity,expiry_date</span>
                  </p>
                </div>
              </div>

              <label
                htmlFor="csv-upload"
                className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-6 text-center transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5]/40"
              >
                <Upload className="h-6 w-6 text-[#0F766E]" />
                <span className="mt-2 text-xs font-semibold text-[#0A1628]">
                  Click to choose a `.csv` file
                </span>
                <span className="mt-1 text-[11px] text-slate-500">
                  Valid rows will be loaded directly into your list
                </span>
                <input
                  ref={fileInputRef}
                  id="csv-upload"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvUpload}
                  className="sr-only"
                />
              </label>

              {csvFeedback && (
                <div className="mt-4 space-y-2 text-xs">
                  {csvFeedback.loadedCount > 0 && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 font-medium text-[#115E59]">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" />
                      <span>Loaded {csvFeedback.loadedCount} valid row(s) from CSV.</span>
                    </div>
                  )}
                  {csvFeedback.errors.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                      <p className="font-semibold">Skipped rows ({csvFeedback.errors.length}):</p>
                      <ul className="mt-1 max-h-28 list-disc space-y-0.5 overflow-y-auto pl-4">
                        {csvFeedback.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Existing Stock Table */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#0F766E]">
                  <PackagePlus className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-semibold text-[#0A1628]">
                    Prepared Existing Stock ({stockItems.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Review your entries before saving
                  </p>
                </div>
              </div>

              {stockItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvFile(
                      'medbridge-initial-stock.csv',
                      serializeStockToCsv(stockItems),
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0A1628] transition-colors hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5 text-[#0F766E]" />
                  Export CSV
                </button>
              )}
            </div>

            {stockItems.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
                <Pill className="h-10 w-10 text-slate-300" />
                <p className="mt-3 font-display text-sm font-semibold text-[#0A1628]">
                  No medicines added yet
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                  Search or enter a medicine on the left, or upload a CSV file matching the
                  3-column pattern.
                </p>
              </div>
            ) : (
              <div className="mt-4 flex-1 overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">Medicine Name</th>
                      <th className="px-3 py-2.5 font-semibold">Quantity</th>
                      <th className="px-3 py-2.5 font-semibold">Expiry Date</th>
                      <th className="px-3 py-2.5 font-semibold">Source</th>
                      <th className="py-2.5 pl-2 text-right font-semibold">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stockItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3 font-medium text-[#0A1628]">
                          {item.medicineName}
                        </td>
                        <td className="px-3 py-3 text-slate-700">{item.quantity}</td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-700">
                          {item.expiryDate}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              item.source === 'catalogue'
                                ? 'bg-[#ECFDF5] text-[#0F766E]'
                                : item.source === 'csv'
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-blue-50 text-[#0A1628]'
                            }`}
                          >
                            {item.source}
                          </span>
                        </td>
                        <td className="py-3 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setStockItems((prev) => prev.filter((x) => x.id !== item.id))
                            }
                            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            aria-label={`Remove ${item.medicineName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {submitStatus && (
              <div
                role="status"
                className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                  submitStatus.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#115E59]'
                }`}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitStatus.text}</span>
              </div>
            )}

            <div className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row">
              <p className="text-xs text-slate-500">
                Multiple batches with different expiry dates are supported.
              </p>
              <button
                type="button"
                onClick={handleSaveStock}
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#115E59] disabled:opacity-60 sm:w-auto"
              >
                {isSubmitting ? 'Saving Stock...' : 'Save Existing Stock'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
