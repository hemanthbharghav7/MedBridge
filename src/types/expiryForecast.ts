export type ExpiryBucket =
  | 'expired'
  | 'within_30'
  | 'within_60'
  | 'within_90'
  | 'safe';

export interface ExpiryBatchItem {
  batchId: number;
  medicineId: number;
  medicineName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  batchNumber: string;
  quantity: number;
  unit: string;
  minThreshold: number;
  expiryDate: string;
  receivedAt: string | null;
  supplierName: string | null;
  daysRemaining: number;
  bucket: ExpiryBucket;
  isFefoRecommended: boolean;
  redistributionEligible: boolean;
  redistributionNote: string;
}

export interface ExpirySummary {
  totalActiveBatches: number;
  expired: number;
  within30: number;
  within60: number;
  within90: number;
  safe: number;
  redistributableCount: number;
}

export type StockoutRiskLevel =
  | 'critical'
  | 'high'
  | 'moderate'
  | 'low'
  | 'low_stock_no_trend'
  | 'insufficient_data';

export interface ForecastMedicineItem {
  medicineId: number;
  medicineName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  unit: string;
  currentStock: number;
  safetyStock: number;
  leadTimeDays: number;
  actualConsumed30d: number;
  actualConsumed90d: number;
  activeConsumptionDays: number;
  avgDailyConsumption: number;
  hasSufficientHistory: boolean;
  forecast7d: number | null;
  forecast30d: number | null;
  forecast90d: number | null;
  forecastedForHorizon: number | null;
  expectedStockRequirement: number;
  estimatedDaysRemaining: number | null;
  stockoutRisk: StockoutRiskLevel;
  limitationNote: string | null;
}

export interface ForecastChartPoint {
  date: string;
  actualConsumed: number | null;
  predictedDailyDemand: number | null;
}

export interface ForecastSummary {
  medicinesTracked: number;
  withSufficientData: number;
  insufficientDataCount: number;
  atRiskCount: number;
}
