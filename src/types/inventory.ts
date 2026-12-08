export type InventoryStockStatus =
  | 'in_stock'
  | 'low_stock'
  | 'critical'
  | 'near_expiry'
  | 'expired'
  | 'out_of_stock';

export type BatchStatus =
  | 'active'
  | 'low_stock'
  | 'critical'
  | 'near_expiry'
  | 'expired'
  | 'depleted';

export type RemoveTransactionType =
  | 'dispensed'
  | 'internal_usage'
  | 'damaged'
  | 'expired'
  | 'adjustment';

export type StockTransactionType =
  | 'initial_stock'
  | 'stock_in'
  | 'dispensed'
  | 'internal_usage'
  | 'damaged'
  | 'expired'
  | 'adjustment'
  | 'consumption'
  | 'transfer_out'
  | 'transfer_in'
  | 'expired_writeoff';

export interface InventoryMedicineRow {
  medicineId: number;
  medicineCode?: string;
  medicineName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  totalAvailableQuantity: number;
  unit: string;
  numberOfBatches: number;
  activeBatches: number;
  minimumStockLevel: number;
  maximumStockLevel: number;
  nearestExpiryDate: string | null;
  stockStatus: InventoryStockStatus;
}

export interface InventorySummary {
  totalMedicines: number;
  inStockCount: number;
  lowStockCount: number;
  nearExpiryCount: number;
  outOfStockOrExpiredCount: number;
  totalAvailableUnits: number;
}

export interface CatalogueMedicine {
  id: number;
  medicineCode?: string;
  medicineName: string;
  genericName: string | null;
  category: string | null;
  dosageForm: string | null;
  strength: string | null;
  unit: string;
  defaultMinThreshold: number;
  defaultMaxThreshold: number;
}

export interface MedicineRequestItem {
  id: number;
  medicineName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  unit: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected';
  requestedByName: string;
  createdAt: string;
}

export interface MedicineBatchDetail {
  id: number;
  batchNumber: string;
  quantity: number;
  initialQuantity: number;
  unit: string;
  supplierName: string | null;
  minThreshold: number;
  maxThreshold: number;
  expiryDate: string;
  receivedAt: string | null;
  status: BatchStatus;
  isFefoRecommended: boolean;
  createdAt: string;
}

export interface MedicineDetailResponse {
  medicine: CatalogueMedicine;
  batches: MedicineBatchDetail[];
  recentTransactions: Array<{
    id: number;
    transactionType: StockTransactionType;
    quantity: number;
    balanceAfter: number | null;
    batchNumber: string | null;
    performedByName: string;
    transactionDate: string;
    remarks: string | null;
  }>;
}

export interface StockHistoryItem {
  id: number;
  medicineId: number;
  medicineName: string;
  unit: string;
  batchNumber: string | null;
  transactionType: StockTransactionType;
  quantity: number;
  balanceAfter: number | null;
  transactionDate: string;
  performedByName: string;
  performedByEmail: string | null;
  remarks: string | null;
  referenceType: string | null;
  referenceId: number | null;
}

export interface StockHistoryDetail extends StockHistoryItem {
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  batchId: number | null;
  expiryDate: string | null;
  supplierName: string | null;
  createdAt: string;
}

export interface AddStockPayload {
  medicineId?: number | null;
  medicineName: string;
  genericName?: string;
  strength?: string;
  dosageForm?: string;
  batchNumber: string;
  quantity: number;
  unit: string;
  expiryDate: string;
  receivedDate: string;
  supplierName?: string;
  minThreshold?: number;
  remarks?: string;
}

export interface RemoveStockPayload {
  batchId: number;
  quantity: number;
  transactionType: RemoveTransactionType;
  remarks?: string;
}

export interface UpdateBatchPayload {
  batchNumber?: string;
  quantity?: number;
  expiryDate?: string;
  receivedAt?: string | null;
  supplierName?: string | null;
  minThreshold?: number;
  remarks?: string;
}
