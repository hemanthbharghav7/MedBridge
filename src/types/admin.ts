export interface AdminOverviewKpis {
  totalCentres: number;
  activeCentres: number;
  totalUsableUnits: number;
  centresNeedingAttention: number;
  expiredBatchesCount: number;
  nearExpiryBatchesCount: number;
  activeTransfersCount: number;
  completedTransfersCount: number;
  openShortagesCount: number;
  openSurplusCount: number;
  pendingMedicineRequestsCount: number;
}

export interface AdminOverviewResponse {
  kpis: AdminOverviewKpis;
  networkSummary: string;
  alertCentres: Array<{
    id: number;
    facilityName: string;
    location: string;
    expiredCount: number;
    lowStockCount: number;
  }>;
  recentTransfers: Array<{
    id: number;
    status: string;
    quantity: number;
    medicineName: string;
    fromFacilityName: string;
    toFacilityName: string;
    createdAt: string;
  }>;
}

export interface AdminCentreSummary {
  id: number;
  facilityName: string;
  facilityType: string;
  addressLine: string | null;
  pinCode: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  contactPhone: string | null;
  contactEmail: string | null;
  isActive: boolean;
  managerName: string | null;
  managerEmail: string | null;
  totalMedicines: number;
  usableUnits: number;
  expiredBatches: number;
  nearExpiryBatches: number;
  lowStockBatches: number;
  openShortages: number;
  openSurplus: number;
  healthStatus: 'healthy' | 'warning' | 'alert' | 'inactive';
}

export interface AdminCentreDetailResponse {
  facility: {
    id: number;
    facilityName: string;
    facilityType: string;
    addressLine: string | null;
    pinCode: string;
    city: string;
    state: string;
    latitude: number | null;
    longitude: number | null;
    contactPhone: string | null;
    contactEmail: string | null;
    isActive: boolean;
    createdAt: string;
  };
  managers: Array<{
    id: number;
    fullName: string;
    email: string;
    phoneNumber: string;
    isActive: boolean;
    lastLoginAt: string | null;
  }>;
  batches: Array<{
    id: number;
    medicineCode: string;
    medicineName: string;
    genericName: string | null;
    batchNumber: string;
    quantity: number;
    unit: string;
    minThreshold: number;
    expiryDate: string;
    daysRemaining: number;
    supplierName: string | null;
    status: string;
  }>;
  shortages: Array<{
    id: number;
    medicineName: string;
    medicineCode: string;
    quantityNeeded: number;
    unit: string;
    urgency: string;
    status: string;
    notes: string | null;
    createdAt: string;
  }>;
  surplus: Array<{
    id: number;
    medicineName: string;
    medicineCode: string;
    batchNumber: string;
    quantityAvailable: number;
    unit: string;
    expiryDate: string;
    status: string;
    notes: string | null;
  }>;
  transfers: Array<{
    id: number;
    direction: 'incoming' | 'outgoing';
    medicineName: string;
    fromFacilityName: string;
    toFacilityName: string;
    quantity: number;
    status: string;
    createdAt: string;
  }>;
}

export interface AdminTransfersResponse {
  transfers: Array<{
    id: number;
    status: string;
    quantityRequested: number;
    quantityApproved: number | null;
    quantityReceived: number | null;
    urgency: string;
    reason: string | null;
    medicineName: string;
    medicineCode: string;
    fromFacilityName: string;
    fromCity: string;
    toFacilityName: string;
    toCity: string;
    createdAt: string;
  }>;
  shortages: Array<{
    id: number;
    medicineName: string;
    medicineCode: string;
    quantityNeeded: number;
    unit: string;
    urgency: string;
    status: string;
    notes: string | null;
    facilityName: string;
    city: string;
    createdAt: string;
  }>;
  surplus: Array<{
    id: number;
    medicineName: string;
    medicineCode: string;
    batchNumber: string;
    quantityAvailable: number;
    unit: string;
    expiryDate: string;
    status: string;
    facilityName: string;
    city: string;
    createdAt: string;
  }>;
}

export interface AdminMedicinesResponse {
  medicines: Array<{
    id: number;
    medicineCode: string;
    medicineName: string;
    genericName: string | null;
    strength: string | null;
    dosageForm: string | null;
    unit: string;
    networkStock: number;
    centresHolding: number;
  }>;
  requests: Array<{
    id: number;
    medicineName: string;
    genericName: string | null;
    strength: string | null;
    dosageForm: string | null;
    unit: string;
    reason: string | null;
    status: 'pending' | 'approved' | 'rejected';
    facilityName: string;
    requestedByName: string;
    createdAt: string;
  }>;
}

export interface AdminUserItem {
  id: number;
  facilityId: number | null;
  facilityName: string | null;
  fullName: string;
  email: string;
  phoneNumber: string;
  role: 'facility_manager' | 'admin';
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminAuditItem {
  id: number;
  action: string;
  entityType: string | null;
  entityId: number | null;
  details: unknown;
  actorName: string;
  facilityName: string;
  createdAt: string;
}
