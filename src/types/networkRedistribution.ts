export interface NetworkTransferMedicine {
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  strength: string | null;
  dosageForm: string | null;
  unit: string;
  transferableQuantity: number;
  nearestExpiryDate: string | null;
}

export interface NetworkFacilityShortage {
  medicineId: number | null;
  medicineCode: string | null;
  medicineName: string;
  quantityNeeded: number;
  unit: string;
  urgency: string;
}

export interface NetworkFacility {
  id: number;
  facilityName: string;
  facilityType: string;
  pinCode: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  shortageCount: number;
  surplusCount: number;
  hasShortage: boolean;
  hasSurplus: boolean;
  availableMedicines: NetworkTransferMedicine[];
  openShortageNeeds: NetworkFacilityShortage[];
}

export interface CurrentNetworkFacility {
  id: number;
  facilityName: string;
  facilityType: string;
  pinCode: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
}

export interface RedistributionRecommendation {
  id: string;
  direction: 'outgoing_surplus' | 'incoming_relief';
  sourceFacilityId: number;
  sourceFacilityName: string;
  sourceCity: string;
  destinationFacilityId: number;
  destinationFacilityName: string;
  destinationCity: string;
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  strength: string | null;
  dosageForm: string | null;
  unit: string;
  batchId: number;
  batchNumber: string;
  transferQuantity: number;
  expiryDate: string;
  daysRemaining: number;
  distanceKm: number | null;
  estimatedTravelMinutes: number | null;
  storageNote: string;
  reason: string;
  alreadyProposed: boolean;
}

export interface SurplusListingItem {
  id: number;
  facilityId: number;
  facilityName: string;
  facilityType: string;
  location: string;
  medicineId: number;
  batchId: number;
  medicineCode: string;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  daysRemaining: number;
  quantityAvailable: number;
  unit: string;
  notes: string | null;
  status: 'available' | 'claimed' | 'cancelled';
  distanceKm: number | null;
  createdAt: string;
}

export interface FacilityShareableBatch {
  batchId: number;
  medicineId: number;
  medicineCode: string;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  unit: string;
  expiryDate: string;
  daysRemaining: number;
}

export interface NearbyFacilityOption {
  id: number;
  facilityName: string;
  facilityType: string;
  city: string;
  state: string;
  distanceKm: number | null;
}

export interface SurplusBoardResponse {
  mySurplus: SurplusListingItem[];
  networkSurplus: SurplusListingItem[];
  myBatches: FacilityShareableBatch[];
  nearbyFacilities: NearbyFacilityOption[];
}
