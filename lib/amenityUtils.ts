export interface FacilityAmenity {
  name: string;
  available: boolean;
}

/**
 * Parse Facility.amenities from JSON array (new structured format), JSON string array,
 * or legacy comma-separated string into normalized FacilityAmenity items.
 */
export function parseFacilityAmenities(
  raw?: string | FacilityAmenity[] | null,
): FacilityAmenity[] {
  if (!raw) return [];

  const normalizeList = (list: unknown[]): FacilityAmenity[] => {
    const seen = new Set<string>();
    const out: FacilityAmenity[] = [];
    for (const entry of list) {
      let name = "";
      let available = true;
      if (typeof entry === "string") {
        name = entry.trim();
      } else if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        name = String(obj.name ?? obj.label ?? "").trim();
        available = obj.available !== false;
      }
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, available });
    }
    return out;
  };

  if (Array.isArray(raw)) {
    return normalizeList(raw);
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return normalizeList(parsed);
      }
    } catch {
      // Fall through to legacy comma-separated parsing
    }
  }

  return normalizeList(trimmed.split(","));
}

/**
 * Serialize FacilityAmenity[] to a deduplicated JSON array string for Facility.amenities.
 */
export function serializeFacilityAmenities(items: FacilityAmenity[]): string {
  const normalized = parseFacilityAmenities(items);
  if (normalized.length === 0) return "";
  return JSON.stringify(normalized);
}

/**
 * Human-readable text summary (useful for search filtering and compact previews).
 */
export function formatAmenitiesSummary(
  raw?: string | FacilityAmenity[] | null,
): string {
  return parseFacilityAmenities(raw)
    .map((a) => (a.available ? a.name : `${a.name} (Unavailable)`))
    .join(", ");
}

/**
 * Check if a bundled item label matches an amenity marked unavailable for a facility.
 */
export function isBundledItemMarkedUnavailable(
  itemLabel: string,
  amenities: FacilityAmenity[],
): boolean {
  const target = String(itemLabel || "").trim().toLowerCase();
  if (!target || amenities.length === 0) return false;
  return amenities.some((a) => {
    if (a.available) return false;
    const am = a.name.toLowerCase();
    return am === target || am.includes(target) || target.includes(am);
  });
}
