import { describe, expect, it } from "vitest";
import {
  formatAmenitiesSummary,
  isBundledItemMarkedUnavailable,
  parseFacilityAmenities,
  serializeFacilityAmenities,
} from "../lib/amenityUtils";

describe("Facility Amenities Utilities", () => {
  it("parses legacy comma-separated amenities into structured available items", () => {
    const parsed = parseFacilityAmenities(
      "Projector, Whiteboard, Theater seating, Air conditioning",
    );
    expect(parsed).toEqual([
      { name: "Projector", available: true },
      { name: "Whiteboard", available: true },
      { name: "Theater seating", available: true },
      { name: "Air conditioning", available: true },
    ]);
  });

  it("serializes and parses structured amenities while preserving unavailable flags and deduplicating", () => {
    const raw = serializeFacilityAmenities([
      { name: "Projector", available: false },
      { name: "projector", available: true },
      { name: "Air Conditioning", available: true },
    ]);

    const parsed = parseFacilityAmenities(raw);
    expect(parsed).toEqual([
      { name: "Projector", available: false },
      { name: "Air Conditioning", available: true },
    ]);
    expect(formatAmenitiesSummary(raw)).toBe(
      "Projector (Unavailable), Air Conditioning",
    );
  });

  it("detects when a bundled venue item matches an unavailable facility amenity", () => {
    const amenities = [
      { name: "Projector", available: false },
      { name: "Whiteboard", available: true },
    ];
    expect(isBundledItemMarkedUnavailable("Projector", amenities)).toBe(true);
    expect(isBundledItemMarkedUnavailable("LCD Projector", amenities)).toBe(true);
    expect(isBundledItemMarkedUnavailable("Whiteboard", amenities)).toBe(false);
  });
});
