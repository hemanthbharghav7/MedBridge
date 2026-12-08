export type TransferStatus =
  | 'suggested'
  | 'awaiting_approval'
  | 'approved'
  | 'dispatched'
  | 'received'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export interface TransferApprovalEvent {
  id: number;
  decision: string;
  remarks: string | null;
  decidedAt: string;
  actorName: string;
}

export interface TransferRequestItem {
  id: number;
  fromFacilityId: number;
  fromFacilityName: string;
  fromLocation: string;
  toFacilityId: number;
  toFacilityName: string;
  toLocation: string;
  isSource: boolean;
  isDestination: boolean;
  medicineId: number;
  medicineCode: string | null;
  medicineName: string;
  unit: string;
  batchId: number | null;
  batchNumber: string | null;
  expiryDate: string | null;
  quantityRequested: number;
  quantityApproved: number | null;
  quantityDispatched: number | null;
  quantityReceived: number | null;
  sourceApproved: boolean;
  destinationApproved: boolean;
  stockReserved: boolean;
  urgency: 'normal' | 'high' | 'critical';
  status: TransferStatus;
  reason: string | null;
  discrepancyNotes: string | null;
  neededByDate: string | null;
  requestedByName: string | null;
  dispatchedAt: string | null;
  receivedAt: string | null;
  createdAt: string;
  history: TransferApprovalEvent[];
}

export type NotificationSeverity = 'info' | 'warning' | 'critical';

export interface NotificationItem {
  id: string;
  dbId: number | null;
  type: string;
  severity: NotificationSeverity;
  title: string;
  message: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  isSystemLive: boolean;
}

export interface NotificationPreferences {
  lowStockAlerts: boolean;
  expiryAlerts: boolean;
  transferUpdates: boolean;
  procurementReminders: boolean;
  aiRecommendations: boolean;
}

export interface FacilitySettingsData {
  id: number;
  facilityName: string;
  facilityType: 'Hospital' | 'Clinic' | 'Primary Healthcare Centre' | 'Other';
  addressLine: string | null;
  pinCode: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  contactPhone: string | null;
  contactEmail: string | null;
}

export interface AccountSettingsData {
  id: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  role: string;
}

export interface SettingsPayload {
  facility: FacilitySettingsData;
  account: AccountSettingsData;
  notificationPreferences: NotificationPreferences;
}
