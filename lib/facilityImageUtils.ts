// Shared multi-image parser & serializer for Facility.imageUrl
// Backward-compatible with legacy single URL strings AND JSON string arrays.

export const MAX_FACILITY_IMAGES = 6;

export function parseFacilityImages(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = String(raw).trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((u) => String(u || '').trim())
          .filter(Boolean)
          .slice(0, MAX_FACILITY_IMAGES);
      }
    } catch {
      // Fall through to single-string fallback
    }
  }

  return [trimmed];
}

export function serializeFacilityImages(images: string[]): string {
  const cleaned = Array.from(
    new Set(
      (images || [])
        .map((u) => String(u || '').trim())
        .filter(Boolean),
    ),
  ).slice(0, MAX_FACILITY_IMAGES);

  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0];
  return JSON.stringify(cleaned);
}

export function getPrimaryFacilityImage(raw?: string | null): string {
  return parseFacilityImages(raw)[0] || '';
}
