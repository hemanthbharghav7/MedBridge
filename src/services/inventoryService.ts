import { getApiBaseUrl, isBackendConfigured } from './authService';
import type {
  AddStockPayload,
  CatalogueMedicine,
  InventoryMedicineRow,
  InventorySummary,
  MedicineDetailResponse,
  MedicineRequestItem,
  RemoveStockPayload,
  StockHistoryDetail,
  StockHistoryItem,
  UpdateBatchPayload,
} from '../types/inventory';

interface ApiResult<T> {
  ok: boolean;
  message: string;
  data?: T;
}

async function apiRequest<T>(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<ApiResult<T>> {
  if (!isBackendConfigured()) {
    return {
      ok: false,
      message: 'Backend API endpoint (VITE_API_BASE_URL) is not configured.',
    };
  }

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      credentials: 'include',
    });

    const json = (await response.json().catch(() => ({}))) as T & {
      ok?: boolean;
      message?: string;
    };

    if (!response.ok) {
      return {
        ok: false,
        message: json.message || `Request failed (${response.status}).`,
      };
    }

    return {
      ok: true,
      message: json.message || 'Success',
      data: json,
    };
  } catch {
    return {
      ok: false,
      message: 'Unable to reach MEDBRIDGE server. Ensure backend is running.',
    };
  }
}

export async function fetchInventoryList(
  token: string,
  params: {
    search?: string;
    status?: string;
    sortBy?: 'name' | 'quantity' | 'expiry';
    sortDir?: 'asc' | 'desc';
  } = {},
): Promise<ApiResult<{ items: InventoryMedicineRow[]; summary: InventorySummary }>> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (params.sortDir) qs.set('sortDir', params.sortDir);

  const query = qs.toString();
  return apiRequest(`/api/inventory${query ? `?${query}` : ''}`, token, {
    method: 'GET',
  });
}

export async function fetchCatalogueMedicines(
  token: string,
  q = '',
): Promise<ApiResult<{ items: CatalogueMedicine[] }>> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest(`/api/inventory/catalogue${qs}`, token, { method: 'GET' });
}

export async function fetchMedicineRequests(
  token: string,
): Promise<ApiResult<{ items: MedicineRequestItem[] }>> {
  return apiRequest('/api/inventory/catalogue/requests', token, { method: 'GET' });
}

export async function requestNewMedicine(
  token: string,
  payload: {
    medicineName: string;
    genericName?: string;
    strength?: string;
    dosageForm?: string;
    unit: string;
    reason?: string;
  },
): Promise<ApiResult<{ request: MedicineRequestItem }>> {
  return apiRequest('/api/inventory/catalogue/request', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMedicineDetail(
  token: string,
  medicineId: number,
): Promise<ApiResult<MedicineDetailResponse>> {
  return apiRequest(`/api/inventory/${medicineId}`, token, { method: 'GET' });
}

export async function updateMedicineMetadata(
  token: string,
  medicineId: number,
  payload: {
    genericName?: string;
    strength?: string;
    dosageForm?: string;
    unit?: string;
    minThreshold?: number;
    maxThreshold?: number;
  },
): Promise<ApiResult<Record<string, unknown>>> {
  return apiRequest(`/api/inventory/${medicineId}`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function addMedicineStock(
  token: string,
  payload: AddStockPayload,
): Promise<ApiResult<Record<string, unknown>>> {
  return apiRequest('/api/inventory/stock/add', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function bulkAddMedicineStock(
  token: string,
  rows: Array<{
    medicineName: string;
    quantity: number;
    expiryDate: string;
    batchNumber?: string;
    unit?: string;
    minThreshold?: number;
    supplierName?: string;
  }>,
  sourceFile?: string,
): Promise<ApiResult<{ importedCount: number }>> {
  return apiRequest('/api/inventory/stock/bulk-add', token, {
    method: 'POST',
    body: JSON.stringify({ rows, sourceFile }),
  });
}

export async function removeMedicineStock(
  token: string,
  payload: RemoveStockPayload,
): Promise<ApiResult<Record<string, unknown>>> {
  return apiRequest('/api/inventory/stock/remove', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateBatchRecord(
  token: string,
  batchId: number,
  payload: UpdateBatchPayload,
): Promise<ApiResult<Record<string, unknown>>> {
  return apiRequest(`/api/inventory/batches/${batchId}`, token, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteBatchRecord(
  token: string,
  batchId: number,
): Promise<ApiResult<Record<string, unknown>>> {
  return apiRequest(`/api/inventory/batches/${batchId}`, token, {
    method: 'DELETE',
  });
}

export async function fetchStockHistory(
  token: string,
  params: {
    medicineId?: string;
    transactionType?: string;
    batchNumber?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: number;
    limit?: number;
  } = {},
): Promise<
  ApiResult<{
    total: number;
    page: number;
    limit: number;
    items: StockHistoryItem[];
    filters: {
      medicines: Array<{ id: number; medicineName: string }>;
      batches: string[];
    };
  }>
> {
  const qs = new URLSearchParams();
  if (params.medicineId) qs.set('medicineId', params.medicineId);
  if (params.transactionType && params.transactionType !== 'all') {
    qs.set('transactionType', params.transactionType);
  }
  if (params.batchNumber) qs.set('batchNumber', params.batchNumber);
  if (params.startDate) qs.set('startDate', params.startDate);
  if (params.endDate) qs.set('endDate', params.endDate);
  if (params.search) qs.set('search', params.search);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));

  const query = qs.toString();
  return apiRequest(`/api/stock-history${query ? `?${query}` : ''}`, token, {
    method: 'GET',
  });
}

export async function fetchStockTransactionDetail(
  token: string,
  transactionId: number,
): Promise<ApiResult<{ transaction: StockHistoryDetail }>> {
  return apiRequest(`/api/stock-history/${transactionId}`, token, {
    method: 'GET',
  });
}

export async function parseStockFileWithAi(
  token: string,
  rawText: string,
): Promise<
  ApiResult<{
    usedAi: boolean;
    rows: Array<{
      medicineName: string;
      quantity: number;
      expiryDate: string;
      batchNumber: string;
      unit: string;
      minThreshold: number;
      supplierName?: string;
    }>;
  }>
> {
  return apiRequest('/api/inventory/parse-stock-ai', token, {
    method: 'POST',
    body: JSON.stringify({ rawText }),
  });
}
