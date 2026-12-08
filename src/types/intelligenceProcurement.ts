export type ShortageUrgency = 'critical' | 'high' | 'normal';
export type ShortageStatus = 'open' | 'matched' | 'fulfilled' | 'cancelled';

export interface NetworkShortageNeed {
  id: number;
  facilityId: number;
  facilityName: string;
  facilityType: string;
  city: string;
  state: string;
  pinCode: string;
  medicineId: number | null;
  medicineCode: string | null;
  medicineName: string;
  quantityNeeded: number;
  unit: string;
  urgency: ShortageUrgency;
  neededByDate: string | null;
  notes: string | null;
  status: ShortageStatus;
  yourAvailableQty: number;
  canHelp: boolean;
  createdAt: string;
}

export interface MyShortageNeed {
  id: number;
  medicineId: number | null;
  medicineCode: string | null;
  medicineName: string;
  quantityNeeded: number;
  unit: string;
  urgency: ShortageUrgency;
  neededByDate: string | null;
  notes: string | null;
  status: ShortageStatus;
  createdAt: string;
}

export interface AiSituationReport {
  facilityName: string;
  location: string;
  totalMedicines: number;
  totalUsableUnits: number;
  lowStockCount: number;
  criticalCount: number;
  nearExpiryMedicines: number;
  openShortageNeeds: number;
  leadTimeDays: number;
}

export interface AiRootCauseItem {
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  riskLevel: string;
  causes: Array<{ factor: string; evidence: string }>;
}

export interface AiStockoutPrediction {
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  unit: string;
  availableQuantity: number;
  safetyStock: number;
  avgDailyConsumption: number | null;
  estimatedCoverageDays: number | null;
  predictedStockoutDate: string | null;
  riskLevel: 'critical' | 'high' | 'moderate' | 'low';
  leadTimeDays: number;
  hasTrend: boolean;
}

export interface AiRecommendedAction {
  medicineId: number;
  medicineName: string;
  actionType: string;
  priority: string;
  reason: string;
  targetRoute: string;
}

export interface AiWhatIfItem {
  medicineId: number;
  medicineName: string;
  isEstimateNote: string;
  scenarios: Array<{
    scenario: string;
    projectedCoverageDays: number;
    outcome: string;
  }>;
}

export interface AiIntelligenceResponse {
  situationReport: AiSituationReport;
  rootCauses: AiRootCauseItem[];
  stockoutPredictions: AiStockoutPrediction[];
  recommendedActions: AiRecommendedAction[];
  whatIfAnalysis: AiWhatIfItem[];
  deterministicSummary: string;
}

export interface AiAskResponse {
  usedGemini: boolean;
  model?: string;
  answer: string;
  fallbackReason?: string;
}

export interface ProcurementRecommendation {
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  unit: string;
  usableStock: number;
  forecastedDemand30d: number;
  incomingStock: number;
  safetyStock: number;
  leadTimeDays: number;
  reorderPoint: number;
  recommendedProcurementQuantity: number;
  activeOrdersCount: number;
  alreadyCoveredByIncoming: boolean;
  priority: 'critical' | 'high' | 'moderate' | 'covered';
  hasForecastTrend: boolean;
}

export interface PurchaseOrderItem {
  id: number;
  orderNumber: string;
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  unit: string;
  supplierId: number | null;
  supplierName: string;
  quantityOrdered: number;
  quantityReceived: number;
  status: 'draft' | 'pending' | 'approved' | 'ordered' | 'partially_received' | 'received' | 'cancelled';
  expectedDeliveryDate: string | null;
  notes: string | null;
  createdAt: string;
}

export interface SupplierOption {
  id: number;
  supplierName: string;
  leadTimeDays: number;
}
