// Venue-locked equipment rules, discontinued resource advisories, and mandatory floor layout checks
// Verified from UNC-GBMO & ICT stakeholder interviews (Engr. Christian Encila, Victor Sabroso).

import { normalizeResourceKey } from "./resourceAvailabilityUtils";

export const DISCONTINUED_RESOURCE_KEYS = new Set(["longtable", "long table"]);

export const LAYOUT_REQUIRED_RESOURCE_KEYS = new Set([
  "paviliontable",
  "pavilion table",
  "pavilion table [pt]",
  "monoblocchairs",
  "monobloc chairs",
  "soundsystem",
  "sound system",
  "ledwall",
  "led wall",
  "led wall (to be approved by nstp)",
  "displayboards",
  "display board for tarp [db]",
  "display boards",
  "displaypanel",
  "display panel [dp]",
  "display panel",
  "rostrum",
  "rostrum [rp]",
  "aircooler",
  "cooler [cf]",
  "air cooler",
  "other",
]);

function matchesAny(haystack: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(haystack));
}

export function isDiscontinuedResource(resourceKeyOrName?: string | null): boolean {
  const norm = normalizeResourceKey(resourceKeyOrName || "");
  return DISCONTINUED_RESOURCE_KEYS.has(norm) || norm.includes("long table");
}

export function getDiscontinuedResourceNotice(resourceKeyOrName?: string | null): string | null {
  if (isDiscontinuedResource(resourceKeyOrName)) {
    return "Discontinued by GBMO — borrow directly from Computer Labs or Engineering Labs";
  }
  return null;
}

/**
 * Returns false if a resource is physically restricted to specific venues and `facilityName` is NOT one of them.
 * If `facilityName` is blank (no venue selected yet), returns true so full browsing still works.
 */
export function isResourceCompatibleWithVenue(
  resourceKeyOrName?: string | null,
  facilityName?: string | null
): boolean {
  const venue = String(facilityName || "").trim();
  if (!venue) return true;

  const key = normalizeResourceKey(resourceKeyOrName || "");

  // Aircon: Social Hall and enclosed AC rooms (AVR, E-Library, Dance Studio, Classrooms)
  if (key === "aircon" || key.includes("air conditioner")) {
    return matchesAny(venue, [/social hall/i, /avr/i, /e-?library/i, /dance studio/i, /classroom/i, /room\s+\d+/i]);
  }

  // Aeratron fan: Social Hall & Student Pavilion
  if (key === "aeratron" || key.includes("aeratron")) {
    return matchesAny(venue, [/social hall/i, /pavilion/i]);
  }

  // Mako Fan: Exclusive to Sports Palace (6) and Student Pavilion (1)
  if (key === "makofan" || key.includes("mako fan")) {
    return matchesAny(venue, [/sports palace/i, /pavilion/i]);
  }

  // LED Wall: Available ONLY in Social Hall and Sports Palace
  if (key === "ledwall" || key.includes("led wall")) {
    return matchesAny(venue, [/social hall/i, /sports palace/i]);
  }

  return true;
}

/**
 * Returns true if selecting any checked physical/ICT items mandates a proposed floor layout.
 * Per Engr. Encila (Interview 6): layout is mandatory on the back of the form whenever
 * borrowing tables, chairs, sound systems, plants, or staging/lighting displays.
 */
export function requiresFloorLayout(
  selectedResources: Record<string, boolean> = {},
  selectedICT: Record<string, boolean> = {}
): boolean {
  const combined = { ...selectedResources, ...selectedICT };
  return Object.entries(combined).some(([key, checked]) => {
    if (!checked) return false;
    const norm = normalizeResourceKey(key);
    if (LAYOUT_REQUIRED_RESOURCE_KEYS.has(norm)) return true;
    return /chair|table|sound|led wall|display|rostrum|plant|light/i.test(norm);
  });
}
