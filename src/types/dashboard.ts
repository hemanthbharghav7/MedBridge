import type { FacilityType, UserRole } from '../services/authService';

export interface SessionUser {
  id?: string | number;
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: UserRole;
}

export interface SessionFacility {
  id?: string | number;
  name: string;
  type?: FacilityType | string;
  city: string;
  state: string;
  pinCode: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface FacilitySession {
  token: string;
  user: SessionUser;
  facility: SessionFacility | null;
}

export interface DashboardSummaryMetrics {
  totalMedicines: number;
  lowStockMedicines: number;
  nearExpiryBatches: number;
  surplusMedicines: number;
}

export interface InventoryOverviewMetrics {
  totalUnits: number;
  inStockCount: number;
  lowStockCount: number;
  criticalStockoutRisks: number;
}

export interface ConsumptionTrendPoint {
  label: string;
  consumedUnits: number;
  restockedUnits?: number;
}

export interface TopConsumedMedicine {
  id?: string | number;
  medicineName: string;
  totalConsumed: number;
  unit?: string;
}

export interface ExpiryAlertBuckets {
  within30Days: number;
  within60Days: number;
  within90Days: number;
  expired: number;
}

export interface AiInsightItem {
  id: string | number;
  title: string;
  summary: string;
  severity: 'info' | 'warning' | 'critical' | 'opportunity';
  category?: string;
  createdAt?: string;
}

export interface PendingActionsSummary {
  incomingTransfers: number;
  outgoingTransfers: number;
  pendingProcurements: number;
  unreadAlerts: number;
}

export interface RecentActivityItem {
  id: string | number;
  title: string;
  description?: string;
  type?: string;
  actor?: string;
  timestamp: string;
}

export interface DashboardOverviewData {
  facility: SessionFacility | null;
  summary: DashboardSummaryMetrics;
  inventoryOverview: InventoryOverviewMetrics;
  consumptionTrends: ConsumptionTrendPoint[];
  topConsumed: TopConsumedMedicine[];
  expiryAlerts: ExpiryAlertBuckets;
  aiInsights: AiInsightItem[];
  pendingActions: PendingActionsSummary;
  recentActivities: RecentActivityItem[];
  lastUpdated: string;
}

export interface DashboardOverviewResult {
  ok: boolean;
  code: 'SUCCESS' | 'BACKEND_NOT_CONFIGURED' | 'UNAUTHORIZED' | 'REQUEST_FAILED';
  message: string;
  data: DashboardOverviewData;
}

export type DashboardNavGroupId =
  | 'overview'
  | 'inventory'
  | 'intelligence'
  | 'network'
  | 'other';

export interface DashboardNavItem {
  id: string;
  label: string;
  path: string;
  group: DashboardNavGroupId;
  groupLabel: string;
  phaseLabel?: string;
  description?: string;
}

