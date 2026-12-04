import { describe, expect, it } from 'vitest';
import {
  getVenueAllocationInfo,
  isCoveredByVenueInclusion,
  normalizeLocationAllocations,
  rollupResourceFromAllocations,
} from '../lib/resourceAllocationUtils';

describe('resourceAllocationUtils', () => {
  it('normalizes per-location allocations and rejects duplicate locations', () => {
    const valid = normalizeLocationAllocations([
      {
        location: 'Sports Palace',
        allocationMode: 'fixed_venue',
        goodQuantity: 5,
        fairQuantity: 0,
        underRepairQuantity: 1,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
      },
      {
        location: 'Student Pavilion',
        allocationMode: 'fixed_venue',
        goodQuantity: 1,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
      },
    ]);

    expect(valid.error).toBeUndefined();
    expect(valid.allocations).toHaveLength(2);
    expect(valid.allocations[0].quantity).toBe(6);
    expect(valid.allocations[1].quantity).toBe(1);

    const dup = normalizeLocationAllocations([
      {
        location: 'Sports Palace',
        allocationMode: 'fixed_venue',
        goodQuantity: 3,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
      },
      {
        location: 'sports palace',
        allocationMode: 'fixed_venue',
        goodQuantity: 2,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
      },
    ]);

    expect(dup.error).toMatch(/Duplicate location/i);
  });

  it('rolls up totals, usable stock, and location summary accurately', () => {
    const rollup = rollupResourceFromAllocations([
      {
        location: 'Sports Palace',
        allocationMode: 'fixed_venue',
        goodQuantity: 5,
        fairQuantity: 0,
        underRepairQuantity: 1,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
      },
      {
        location: 'Student Pavilion',
        allocationMode: 'fixed_venue',
        goodQuantity: 1,
        fairQuantity: 0,
        underRepairQuantity: 0,
        damagedQuantity: 0,
        unrepairableQuantity: 0,
      },
    ]);

    expect(rollup.quantity).toBe(7);
    expect(rollup.available).toBe(6);
    expect(rollup.underRepairQuantity).toBe(1);
    expect(rollup.locationSummary).toBe('Sports Palace (6), Student Pavilion (1)');
  });

  it('computes fixed-venue vs shared-pool (borrowable) availability correctly', () => {
    const makoFan = {
      quantity: 7,
      available: 6,
      locationAllocations: [
        {
          location: 'Sports Palace',
          allocationMode: 'fixed_venue' as const,
          quantity: 6,
          goodQuantity: 5,
          fairQuantity: 0,
          underRepairQuantity: 1,
          damagedQuantity: 0,
          unrepairableQuantity: 0,
        },
        {
          location: 'Student Pavilion',
          allocationMode: 'fixed_venue' as const,
          quantity: 1,
          goodQuantity: 1,
          fairQuantity: 0,
          underRepairQuantity: 0,
          damagedQuantity: 0,
          unrepairableQuantity: 0,
        },
      ],
    };

    const spInfo = getVenueAllocationInfo(makoFan, 'Sports Palace');
    expect(spInfo.isFixedOnly).toBe(true);
    expect(spInfo.venueUsable).toBe(5);
    expect(spInfo.borrowableFromOtherVenues).toBe(0);

    const shInfo = getVenueAllocationInfo(makoFan, 'Social Hall');
    expect(shInfo.venueUsable).toBe(0);

    const monobloc = {
      quantity: 1000,
      available: 980,
      locationAllocations: [
        {
          location: 'Social Hall',
          allocationMode: 'shared_pool' as const,
          quantity: 150,
          goodQuantity: 140,
          fairQuantity: 10,
          underRepairQuantity: 0,
          damagedQuantity: 0,
          unrepairableQuantity: 0,
        },
        {
          location: 'Sports Palace',
          allocationMode: 'shared_pool' as const,
          quantity: 300,
          goodQuantity: 280,
          fairQuantity: 0,
          underRepairQuantity: 20,
          damagedQuantity: 0,
          unrepairableQuantity: 0,
        },
        {
          location: 'GBMO Warehouse',
          allocationMode: 'shared_pool' as const,
          quantity: 550,
          goodQuantity: 550,
          fairQuantity: 0,
          underRepairQuantity: 0,
          damagedQuantity: 0,
          unrepairableQuantity: 0,
        },
      ],
    };

    const chairInfo = getVenueAllocationInfo(monobloc, 'Social Hall');
    expect(chairInfo.isSharedPool).toBe(true);
    expect(chairInfo.venueUsable).toBe(150);
    expect(chairInfo.campusUsable).toBe(980);
    expect(chairInfo.borrowableFromOtherVenues).toBe(830);
  });

  it('only hides items explicitly marked Fixed-to-Venue for that facility (no hardcoded alias guessing)', () => {
    // Free-text amenity name alone does NOT silently hide Air Conditioner from Resources Needed
    expect(
      isCoveredByVenueInclusion({
        resourceId: 'airConditioner',
        resourceLabel: 'Air Conditioner',
        venueAmenityNames: ['Built-in Stage', 'Air Con', 'Rostrum'],
        selectedFacility: 'Social Hall',
      })
    ).toBe(false);

    // Explicit Fixed-to-Venue allocation hides item for that venue
    expect(
      isCoveredByVenueInclusion({
        resourceId: 'makoFan',
        resourceLabel: 'Mako Fan',
        selectedFacility: 'Sports Palace',
        catalogItem: {
          locationAllocations: [
            {
              location: 'Sports Palace',
              allocationMode: 'fixed_venue',
              goodQuantity: 6,
              fairQuantity: 0,
              underRepairQuantity: 0,
              damagedQuantity: 0,
              unrepairableQuantity: 0,
            },
          ],
        },
      })
    ).toBe(true);

    // Monobloc Chairs are never hidden from Resources Needed
    expect(
      isCoveredByVenueInclusion({
        resourceId: 'monoblocChairs',
        resourceLabel: 'Monobloc Chairs',
        selectedFacility: 'Social Hall',
      })
    ).toBe(false);
  });
});
