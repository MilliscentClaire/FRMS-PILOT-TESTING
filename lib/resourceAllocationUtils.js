/**
 * Shared per-location resource allocation & condition rollup utilities.
 * Used by both server/index.js and frontend components.
 */

export const VALID_ALLOCATION_MODES = ['fixed_venue', 'shared_pool'];

/**
 * Normalize and validate an array of per-location allocation rows.
 * Each row's `quantity` is automatically derived from the sum of its 5 condition counts.
 * @param {Array<Record<string, any>>} rawAllocations
 * @returns {{ allocations: Array<Record<string, any>>, error?: string }}
 */
export function normalizeLocationAllocations(rawAllocations) {
  if (!Array.isArray(rawAllocations)) {
    return { allocations: [] };
  }

  const seenLocations = new Set();
  const normalized = [];

  for (let i = 0; i < rawAllocations.length; i++) {
    const row = rawAllocations[i] || {};
    const location = String(row.location || '').trim();
    if (!location) {
      return { allocations: [], error: `Location row #${i + 1} must specify a location name.` };
    }

    const locKey = location.toLowerCase();
    if (seenLocations.has(locKey)) {
      return { allocations: [], error: `Duplicate location "${location}" is not allowed.` };
    }
    seenLocations.add(locKey);

    const allocationMode = VALID_ALLOCATION_MODES.includes(row.allocationMode)
      ? row.allocationMode
      : 'shared_pool';

    const goodQuantity = Number(row.goodQuantity ?? 0);
    const fairQuantity = Number(row.fairQuantity ?? 0);
    const underRepairQuantity = Number(row.underRepairQuantity ?? row.needsRepairQuantity ?? 0);
    const damagedQuantity = Number(row.damagedQuantity ?? 0);
    const unrepairableQuantity = Number(row.unrepairableQuantity ?? row.missingQuantity ?? 0);

    const counts = [
      goodQuantity,
      fairQuantity,
      underRepairQuantity,
      damagedQuantity,
      unrepairableQuantity,
    ];

    if (counts.some((n) => !Number.isInteger(n) || n < 0)) {
      return {
        allocations: [],
        error: `Condition counts for "${location}" must be non-negative whole numbers.`,
      };
    }

    const quantity = counts.reduce((sum, n) => sum + n, 0);
    const notes = row.notes !== undefined && row.notes !== null ? String(row.notes).trim() || null : null;

    normalized.push({
      location,
      allocationMode,
      quantity,
      goodQuantity,
      fairQuantity,
      underRepairQuantity,
      damagedQuantity,
      unrepairableQuantity,
      notes,
    });
  }

  return { allocations: normalized };
}

/**
 * Derive aggregate condition string from condition breakdown counts.
 */
export function deriveConditionFromCounts({
  goodQuantity = 0,
  fairQuantity = 0,
  underRepairQuantity = 0,
  damagedQuantity = 0,
  unrepairableQuantity = 0,
}) {
  const usable = goodQuantity + fairQuantity;
  if (usable <= 0) return 'out_of_service';
  if (goodQuantity > 0 && fairQuantity === 0 && underRepairQuantity === 0 && damagedQuantity === 0 && unrepairableQuantity === 0) {
    return 'good';
  }
  if (damagedQuantity + underRepairQuantity > usable) {
    return 'damaged_under_maintenance';
  }
  if (fairQuantity > goodQuantity) {
    return 'fair';
  }
  return goodQuantity > 0 ? 'good' : 'fair';
}

/**
 * Build a concise human-readable location summary string from allocations.
 */
export function summarizeAllocationLocations(allocations) {
  if (!Array.isArray(allocations) || allocations.length === 0) return '';
  if (allocations.length === 1) return allocations[0].location;
  const parts = allocations.map((a) => {
    const qty =
      a.quantity !== undefined && a.quantity !== null
        ? Number(a.quantity)
        : Number(a.goodQuantity ?? 0) +
          Number(a.fairQuantity ?? 0) +
          Number(a.underRepairQuantity ?? 0) +
          Number(a.damagedQuantity ?? 0) +
          Number(a.unrepairableQuantity ?? 0);
    return `${a.location} (${qty})`;
  });
  const joined = parts.join(', ');
  return joined.length > 120 ? `${allocations[0].location} + ${allocations.length - 1} more` : joined;
}

/**
 * Roll up per-location allocations into parent Resource totals, condition, and location summary.
 */
export function rollupResourceFromAllocations(allocations) {
  let quantity = 0;
  let goodQuantity = 0;
  let fairQuantity = 0;
  let underRepairQuantity = 0;
  let damagedQuantity = 0;
  let unrepairableQuantity = 0;

  for (const row of allocations || []) {
    goodQuantity += Number(row.goodQuantity ?? 0);
    fairQuantity += Number(row.fairQuantity ?? 0);
    underRepairQuantity += Number(row.underRepairQuantity ?? 0);
    damagedQuantity += Number(row.damagedQuantity ?? 0);
    unrepairableQuantity += Number(row.unrepairableQuantity ?? 0);
    quantity +=
      Number(row.goodQuantity ?? 0) +
      Number(row.fairQuantity ?? 0) +
      Number(row.underRepairQuantity ?? 0) +
      Number(row.damagedQuantity ?? 0) +
      Number(row.unrepairableQuantity ?? 0);
  }

  const available = goodQuantity + fairQuantity;
  const condition = deriveConditionFromCounts({
    goodQuantity,
    fairQuantity,
    underRepairQuantity,
    damagedQuantity,
    unrepairableQuantity,
  });
  const locationSummary = summarizeAllocationLocations(allocations);

  return {
    quantity,
    goodQuantity,
    fairQuantity,
    underRepairQuantity,
    damagedQuantity,
    unrepairableQuantity,
    available,
    condition,
    locationSummary,
  };
}

/**
 * Compute venue-specific availability and cross-facility borrowable pool info
 * for a given resource and selected facility name.
 */
export function getVenueAllocationInfo(resource, facilityName) {
  const allocations = Array.isArray(resource?.locationAllocations)
    ? resource.locationAllocations
    : [];

  if (allocations.length === 0) {
    const usable = Number(resource?.available ?? (Number(resource?.goodQuantity ?? 0) + Number(resource?.fairQuantity ?? 0)));
    return {
      hasAllocations: false,
      isFixedOnly: false,
      isSharedPool: false,
      venueAllocation: null,
      venueUsable: usable,
      venueTotal: Number(resource?.quantity ?? 0),
      campusUsable: usable,
      borrowableFromOtherVenues: 0,
    };
  }

  const normFacility = String(facilityName || '').trim().toLowerCase();
  const venueAllocation = normFacility
    ? allocations.find((a) => String(a.location || '').trim().toLowerCase() === normFacility) || null
    : null;

  const isFixedOnly = allocations.every((a) => a.allocationMode === 'fixed_venue');
  const isSharedPool = allocations.some((a) => a.allocationMode === 'shared_pool');

  const venueUsable = venueAllocation
    ? Number(venueAllocation.goodQuantity ?? 0) + Number(venueAllocation.fairQuantity ?? 0)
    : 0;
  const venueTotal = venueAllocation ? Number(venueAllocation.quantity ?? 0) : 0;

  const campusUsable = allocations
    .filter((a) => (isSharedPool ? a.allocationMode === 'shared_pool' : true))
    .reduce((sum, a) => sum + Number(a.goodQuantity ?? 0) + Number(a.fairQuantity ?? 0), 0);

  const borrowableFromOtherVenues = isSharedPool
    ? Math.max(0, campusUsable - venueUsable)
    : 0;

  return {
    hasAllocations: true,
    isFixedOnly,
    isSharedPool,
    venueAllocation,
    venueUsable,
    venueTotal,
    campusUsable,
    borrowableFromOtherVenues,
  };
}

/**
 * Determine whether a resource is explicitly marked as `Fixed to Venue`
 * for the selected facility in Resource Inventory.
 * Uses only explicit admin-configured `fixed_venue` allocations (no hardcoded text/synonym guessing).
 * Monobloc Chairs are never hidden from Resources Needed so requestors can enter exact quantities.
 */
export function isCoveredByVenueInclusion({
  resourceId,
  resourceLabel,
  catalogItem = null,
  selectedFacility = null,
}) {
  const labelNorm = String(resourceLabel || resourceId || '').toLowerCase();
  if (/monobloc\s*chair/.test(labelNorm)) return false;

  if (catalogItem && selectedFacility) {
    const allocInfo = getVenueAllocationInfo(catalogItem, selectedFacility);
    if (allocInfo.venueAllocation?.allocationMode === 'fixed_venue') {
      return true;
    }
  }

  return false;
}
