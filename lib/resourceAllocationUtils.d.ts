export type AllocationMode = 'fixed_venue' | 'shared_pool';

export interface ResourceLocationAllocationInput {
  id?: string;
  location: string;
  allocationMode: AllocationMode;
  quantity?: number;
  goodQuantity: number;
  fairQuantity: number;
  underRepairQuantity: number;
  damagedQuantity: number;
  unrepairableQuantity: number;
  notes?: string | null;
}

export interface NormalizedLocationAllocation {
  location: string;
  allocationMode: AllocationMode;
  quantity: number;
  goodQuantity: number;
  fairQuantity: number;
  underRepairQuantity: number;
  damagedQuantity: number;
  unrepairableQuantity: number;
  notes: string | null;
}

export interface ResourceRollup {
  quantity: number;
  goodQuantity: number;
  fairQuantity: number;
  underRepairQuantity: number;
  damagedQuantity: number;
  unrepairableQuantity: number;
  available: number;
  condition: string;
  locationSummary: string;
}

export interface VenueAllocationInfo {
  hasAllocations: boolean;
  isFixedOnly: boolean;
  isSharedPool: boolean;
  venueAllocation: ResourceLocationAllocationInput | null;
  venueUsable: number;
  venueTotal: number;
  campusUsable: number;
  borrowableFromOtherVenues: number;
}

export const VALID_ALLOCATION_MODES: readonly AllocationMode[];

export function normalizeLocationAllocations(
  rawAllocations: ResourceLocationAllocationInput[] | undefined | null
): { allocations: NormalizedLocationAllocation[]; error?: string };

export function deriveConditionFromCounts(counts: {
  goodQuantity?: number;
  fairQuantity?: number;
  underRepairQuantity?: number;
  damagedQuantity?: number;
  unrepairableQuantity?: number;
}): string;

export function summarizeAllocationLocations(
  allocations: Array<{ location: string; quantity: number }>
): string;

export function rollupResourceFromAllocations(
  allocations: ResourceLocationAllocationInput[]
): ResourceRollup;

export function getVenueAllocationInfo(
  resource: {
    quantity?: number;
    available?: number;
    goodQuantity?: number;
    fairQuantity?: number;
    locationAllocations?: ResourceLocationAllocationInput[];
  },
  facilityName?: string | null
): VenueAllocationInfo;

export function isCoveredByVenueInclusion(params: {
  resourceId?: string;
  resourceLabel?: string;
  venueAmenityNames?: string[];
  catalogItem?: {
    quantity?: number;
    available?: number;
    goodQuantity?: number;
    fairQuantity?: number;
    locationAllocations?: ResourceLocationAllocationInput[];
  } | null;
  selectedFacility?: string | null;
}): boolean;
