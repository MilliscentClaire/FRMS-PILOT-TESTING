// Step 3: Resources & ICT (GBM Sheet UNC-FM-GB-25)
// Only Section III (Resources Needed) and Section IV (ICT Resources)
// Equipment inventory table has been removed per GBM engineer direction

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { fetchWithAuth } from "../../lib/apiClient";
import {
  isBundledItemMarkedUnavailable,
  parseFacilityAmenities,
  type FacilityAmenity,
} from "../../lib/amenityUtils";
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";
import {
  physicalResources,
  quantityResources,
  ictResources,
  ictQuantityResources,
  type CatalogResourceItem,
} from "./constants";
import {
  FRONTEND_TO_DB_NAME_ALIASES,
  RESOURCE_ID_TO_DB_NAME,
  normalizeResourceKey,
  resolveResourceRecord,
} from "../../lib/resourceAvailabilityUtils";
import {
  getDiscontinuedResourceNotice,
  isDiscontinuedResource,
  isResourceCompatibleWithVenue,
  requiresFloorLayout,
} from "../../lib/venueResourceRules";

interface Step3Props {
  selectedResources: { [key: string]: boolean };
  handleResourceToggle: (id: string) => void;
  resourceQuantities: { [key: string]: string };
  setResourceQuantities: React.Dispatch<
    React.SetStateAction<{ [key: string]: string }>
  >;
  otherResource: string;
  setOtherResource: (val: string) => void;

  selectedICT: { [key: string]: boolean };
  handleICTToggle: (id: string) => void;
  ictQuantities: { [key: string]: string };
  setICTQuantities: React.Dispatch<
    React.SetStateAction<{ [key: string]: string }>
  >;
  otherICT: string;
  setOtherICT: (val: string) => void;

  layoutFileUrl?: string;
  setLayoutFileUrl?: (val: string) => void;
  layoutDescription?: string;
  setLayoutDescription?: (val: string) => void;
  availableQuantities?: Record<string, number>;
  catalogResources?: CatalogResourceItem[];
  resourceFees?: Record<string, number>;  // rentalFee per resource name
  currentUserRole?: string;               // to conditionally show cost estimate
  bundledResourceIds?: Set<string>;       // IDs pre-checked and locked from venue
  selectedFacility?: string;              // Venue selected in Step 2 to filter resources
  facilityBundleOverride?: FacilityBundle; // data-driven bundle (e.g. from Facility.bundledResources)
  facilityAmenitiesRaw?: string;          // Optional Facility.amenities for selected venue
  selectedVenueAmenities?: Record<string, boolean>;
  onToggleVenueAmenity?: (amenityName: string) => void;
}

export interface BundleItem {
  label: string;
  qty?: number;
  resourceId?: string;
  note?: string;
}

export interface FacilityBundle {
  name: string;
  items: BundleItem[];
}

const bi = (label: string, qty?: number, resourceId?: string, note?: string): BundleItem => ({ label, qty, resourceId, note });

/**
 * Default fallback bundles (used only when no Facility.bundledResources data is supplied).
 * Prefer passing `facilityBundleOverride` built from the database.
 */
export const FACILITY_BUNDLED_INFO: Record<string, FacilityBundle> = {
  'Sports Palace': {
    name: 'Sports Palace',
    items: [
      bi('Hanging Speakers', 16), bi('Integrated Sound System', undefined, 'soundSystem'), bi('LED Wall', undefined, 'ledWall'),
      bi('Mako Fans', 6, 'makoFan'), bi('Shotclocks', 2), bi('Scoreboards', 2), bi('Basketball Rings', 2),
      bi('Flat Screen TV', 1), bi('Permanent Stage'), bi('Monobloc Chairs'),
    ],
  },
  'Covered Court A': {
    name: 'Covered Court A',
    items: [bi('Basketball Rings', 2), bi('Bleacher Set', 1), bi('Stage', 1), bi('Scoreboard'), bi('Monobloc Chairs')],
  },
  'Covered Court B': {
    name: 'Covered Court B',
    items: [bi('Basketball Rings', 2), bi('Bleacher Set', 1), bi('Stage', 1), bi('Scoreboard'), bi('Monobloc Chairs')],
  },
  'Combined Covered Court': {
    name: 'Combined Covered Court A & B',
    items: [bi('Basketball Rings', 4), bi('Bleachers', 2), bi('Stage', 1), bi('Scoreboards', 2), bi('Monobloc Chairs', undefined, undefined, 'Up to 1,000 capacity')],
  },
  'Student Pavilion': {
    name: 'Student Pavilion',
    items: [
      bi('Aeratron Fans', 8, 'aeratron'), bi('Ceiling Fans', 4), bi('Flood Lights & Fluorescent Lights', 2),
      bi('Mako Fan', 1, 'makoFan'), bi('Permanent Stage'), bi('Whiteboard'), bi('Monobloc Chairs'),
    ],
  },
  'Chapel': {
    name: 'University Chapel',
    items: [
      bi('Wall Speakers', 4), bi('Microphone', 1, 'microphone'), bi('Integrated Sound System', undefined, 'soundSystem'),
      bi('Stand Fans', 5), bi('Industrial Fans', 2), bi('Wall Fans', 4), bi('Fixed Church Pews'),
    ],
  },
  'Social Hall': {
    name: 'Social Hall',
    items: [
      bi('Built-in Stage'), bi('Monobloc Chairs', 150, undefined, 'Approximate count'),
      bi('Air-conditioning Units', undefined, 'aircon'), bi('Dedicated Rostrum [RP]', undefined, 'rostrum'),
    ],
  },
  'E-Library': {
    name: 'University E-Library',
    items: [bi('Air-Conditioning Units', 5, 'aircon'), bi('Wall Fans', 8), bi('Reading Tables & Chairs'), bi('Assigned Security Personnel')],
  },
};

/**
 * Parse Facility.bundledResources. Accepts a JSON array of strings or objects,
 * or falls back to comma/newline separated text.
 */
export function parseBundledResources(raw: string | null | undefined): BundleItem[] {
  if (raw === null || raw === undefined) return [];
  const text = String(raw).trim();
  if (!text) return [];
  const fromString = (s: string): BundleItem => {
    const m = s.trim().match(/^(\d+)\s*[x×]?\s+(.+)$/i);
    return m ? { label: m[2].trim(), qty: parseInt(m[1], 10) } : { label: s.trim() };
  };
  try {
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.items) ? parsed.items : null;
    if (arr) {
      return arr
        .map((entry: any): BundleItem | null => {
          if (typeof entry === 'string') return entry.trim() ? fromString(entry) : null;
          if (entry && typeof entry === 'object') {
            const label = String(entry.label ?? entry.name ?? '').trim();
            if (!label) return null;
            const q = entry.qty ?? entry.quantity;
            const qty = q === undefined || q === null || q === '' || Number.isNaN(Number(q)) ? undefined : Number(q);
            return {
              label,
              qty,
              resourceId: entry.resourceId ? String(entry.resourceId) : undefined,
              note: entry.note ? String(entry.note) : undefined,
            };
          }
          return null;
        })
        .filter((x: BundleItem | null): x is BundleItem => !!x);
    }
  } catch {
    /* not JSON - fall through to text parsing */
  }
  return text
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(fromString);
}

// ── Row component for a checkbox resource item ──────────────────────────────
function ResourceRow({
  id,
  label,
  checked,
  onToggle,
  qty,
  onQtyChange,
  unit,
  availableQty,
  rentalFee,
  isGuest,
  isLocked,
  optedOut,
  onBundleToggle,
  discontinuedNote,
  location,
  notes,
  condition,
}: {
  id: string;
  label: string;
  checked: boolean;
  onToggle: () => void;
  qty?: string;
  onQtyChange?: (v: string) => void;
  unit?: string;
  availableQty?: number;
  rentalFee?: number;
  isGuest?: boolean;
  isLocked?: boolean;   // true when the row belongs to the venue bundle (no charge)
  optedOut?: boolean;   // bundled row the requester removed
  onBundleToggle?: () => void;
  discontinuedNote?: string | null;
  location?: string | null;
  notes?: string | null;
  condition?: string | null;
}) {
  const bundled = !!isLocked;
  const discontinued = !!discontinuedNote;
  const showChecked = bundled ? !optedOut : discontinued ? false : checked;
  const detailParts = [
    location?.trim() || "",
    condition && condition.toLowerCase() !== "good"
      ? `Condition: ${condition.replace(/_/g, " ")}`
      : "",
    notes?.trim() || "",
  ].filter(Boolean);
  return (
    <div className={`flex items-center gap-3 py-2.5 px-3 border-b border-gray-100 last:border-0 transition-colors ${bundled ? (optedOut ? 'bg-gray-50' : 'bg-rose-50/40') : discontinued ? 'bg-gray-50/80' : 'hover:bg-gray-50'
      }`}>
      <Checkbox
        id={id}
        checked={showChecked}
        onCheckedChange={bundled ? () => onBundleToggle?.() : discontinued ? undefined : onToggle}
        className="flex-shrink-0"
        disabled={discontinued || (!bundled && availableQty === 0)}
        title={discontinuedNote || (bundled ? (optedOut ? 'Re-include bundle item' : 'Opt out of bundle item') : undefined)}
      />
      <div className="flex-1 min-w-0">
        <div>
          <label
            htmlFor={id}
            className={`text-sm select-none ${discontinued ? 'text-gray-400 line-through cursor-not-allowed' : 'cursor-pointer'} ${bundled && optedOut ? 'text-gray-400 line-through' : ''
              } ${availableQty === 0 && !bundled ? 'text-gray-400' : ''}`}
          >
            {label}
          </label>
          {discontinuedNote && (
            <span className="ml-2 inline-flex items-center text-[11px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
              {discontinuedNote}
            </span>
          )}
          {bundled && (
            <span
              className={`ml-2 inline-flex items-center text-xs font-semibold border px-1.5 py-0.5 rounded ${optedOut ? 'text-gray-500 bg-gray-100 border-gray-200' : 'text-[#C41E3A] bg-rose-100 border-rose-200'}`}
              title={optedOut ? 'Opt out of bundle item' : 'Included in venue bundle - no extra charge'}
            >
              {optedOut ? 'BUNDLE - removed' : 'BUNDLE'}
            </span>
          )}
          {!isLocked && !discontinued && availableQty !== undefined && (
            <span
              className={`ml-2 text-xs font-medium px-1.5 py-0.5 rounded ${availableQty > 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                }`}
            >
              {availableQty > 0 ? `${availableQty} available` : 'Not available'}
            </span>
          )}
          {!isLocked && isGuest && rentalFee !== undefined && rentalFee > 0 && (
            <span className="ml-2 text-xs font-semibold text-emerald-700">
              ₱{rentalFee.toLocaleString('en-PH', { minimumFractionDigits: 2 })}/unit
            </span>
          )}
        </div>
        {!discontinued && detailParts.length > 0 && (
          <p className="text-[11px] text-gray-500 mt-0.5 truncate" title={detailParts.join(" • ")}>
            {detailParts.join(" • ")}
          </p>
        )}
      </div>
      {unit && (
        <div className="w-24 sm:w-36 flex-shrink-0 flex flex-col justify-center">
          {checked && !bundled ? (
            <>
              <Input
                type="number"
                min="1"
                max={
                  availableQty !== undefined && availableQty > 0
                    ? availableQty
                    : undefined
                }
                placeholder={`# ${unit}`}
                value={qty || ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (!raw) {
                    onQtyChange?.("");
                    return;
                  }
                  const val = parseInt(raw, 10);
                  if (Number.isNaN(val)) return;
                  const max = availableQty !== undefined && availableQty > 0 ? availableQty : Infinity;
                  onQtyChange?.(String(Math.min(Math.max(1, val), max)));
                }}
                className="h-7 text-sm"
              />
              {availableQty !== undefined && availableQty > 0 && (
                <p className="text-[10px] text-gray-400 pl-0.5 mt-0.5">
                  max {availableQty} {unit}
                </p>
              )}
            </>
          ) : (
            <div className="h-7" />
          )}
        </div>
      )}
    </div>
  );
}

export function Step3ResourcesEquipment({
  selectedResources,
  handleResourceToggle,
  resourceQuantities,
  setResourceQuantities,
  otherResource,
  setOtherResource,
  selectedICT,
  handleICTToggle,
  ictQuantities,
  setICTQuantities,
  otherICT,
  setOtherICT,
  layoutFileUrl,
  setLayoutFileUrl,
  layoutDescription,
  setLayoutDescription,
  availableQuantities,
  catalogResources = [],
  resourceFees,
  currentUserRole,
  bundledResourceIds = new Set(),
  selectedFacility = "",
  facilityBundleOverride,
  facilityAmenitiesRaw,
  selectedVenueAmenities = {},
  onToggleVenueAmenity,
}: Step3Props) {
  const [venueAmenities, setVenueAmenities] = useState<FacilityAmenity[]>(() =>
    parseFacilityAmenities(facilityAmenitiesRaw),
  );

  useEffect(() => {
    if (facilityAmenitiesRaw !== undefined) {
      setVenueAmenities(parseFacilityAmenities(facilityAmenitiesRaw));
      return;
    }
    if (!selectedFacility) {
      setVenueAmenities([]);
      return;
    }
    let cancelled = false;
    fetchWithAuth("/api/facilities")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (cancelled || !Array.isArray(list)) return;
        const matched = list.find(
          (f: any) =>
            String(f?.name || "").trim().toLowerCase() ===
            selectedFacility.trim().toLowerCase(),
        );
        setVenueAmenities(parseFacilityAmenities(matched?.amenities));
      })
      .catch(() => {
        // Ignore network errors in standalone/test renders
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFacility, facilityAmenitiesRaw]);
  // Find facility profile: data-driven override first, else default fallback by venue name
  const matchedFacilityKey = Object.keys(FACILITY_BUNDLED_INFO).find((k) =>
    selectedFacility && selectedFacility.toLowerCase().includes(k.toLowerCase())
  );
  const facilityBundled: FacilityBundle | null =
    facilityBundleOverride && facilityBundleOverride.items
      ? facilityBundleOverride
      : matchedFacilityKey
        ? FACILITY_BUNDLED_INFO[matchedFacilityKey]
        : null;

  const [optedOutBundleIds, setOptedOutBundleIds] = useState<Set<string>>(new Set());
  const [expandedBundleIdx, setExpandedBundleIdx] = useState<number | null>(null);

  const allFrontendRows = [
    ...physicalResources.map((r) => ({ ...r, domPrefix: "resource" })),
    ...quantityResources.map((r) => ({ ...r, domPrefix: "resource" })),
    ...ictResources.map((r) => ({ ...r, domPrefix: "ict" })),
    ...ictQuantityResources.map((r) => ({ ...r, domPrefix: "ict" })),
  ] as { id: string; label: string; domPrefix: string }[];

  // Resolve a bundle item to a frontend row id (if any) and catalog record (if any)
  const resolveBundleItem = (item: BundleItem) => {
    const explicitRow = item.resourceId ? allFrontendRows.find((r) => r.id === item.resourceId) : undefined;
    const catalogItem =
      (item.resourceId ? resolveResourceRecord(item.resourceId, catalogResources) : null) ||
      resolveResourceRecord(item.label, catalogResources) ||
      null;
    let row = explicitRow;
    if (!row && catalogItem) {
      row = allFrontendRows.find((r) => {
        const c = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
        return c && String(c.id) === String(catalogItem.id);
      });
    }
    let domId: string | undefined;
    if (row) domId = `${row.domPrefix}-${row.id}`;
    else if (catalogItem) {
      const ict = catalogItem.category === "ict" || catalogItem.managedBy === "ict";
      domId = `${ict ? "ict" : "resource"}-db-${catalogItem.id}`;
    }
    return { row, catalogItem, domId };
  };

  const bundleResolutions = (facilityBundled?.items || []).map(resolveBundleItem);

  const effectiveLockedIds = new Set(bundledResourceIds);
  bundleResolutions.forEach((res) => {
    if (res.row) effectiveLockedIds.add(res.row.id);
    else if (res.catalogItem) effectiveLockedIds.add(`db:${res.catalogItem.id}`);
  });

  const toggleBundleOptOut = (id: string) =>
    setOptedOutBundleIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const bundleRowProps = (id: string) => ({
    isLocked: effectiveLockedIds.has(id),
    optedOut: optedOutBundleIds.has(id),
    onBundleToggle: () => toggleBundleOptOut(id),
  });

  const flashRow = (domId?: string) => {
    if (!domId || typeof document === "undefined") return;
    const el = document.getElementById(domId);
    if (!el) return;
    const target = (el.closest("div.flex") as HTMLElement) || el;
    if (typeof target.scrollIntoView === "function") target.scrollIntoView({ behavior: "smooth", block: "center" });
    const ring = ["ring-2", "ring-[#C41E3A]", "ring-inset", "bg-amber-50"];
    target.classList.add(...ring);
    window.setTimeout(() => target.classList.remove(...ring), 1500);
  };

  const handleBundleChipClick = (idx: number) => {
    setExpandedBundleIdx((cur) => (cur === idx ? null : idx));
    flashRow(bundleResolutions[idx]?.domId);
  };

  // Match hardcoded rows to live DB catalog records and find any newly added/dynamic DB resources
  const mappedCatalogIds = new Set<string>();
  const findCatalogForHardcoded = (id: string, label: string): CatalogResourceItem | null => {
    const match =
      resolveResourceRecord(id, catalogResources) ||
      resolveResourceRecord(label, catalogResources);
    if (match) mappedCatalogIds.add(String(match.id));
    return match;
  };

  // Pre-scan all hardcoded lists so dynamic lists exclude them reliably
  [
    ...physicalResources,
    ...quantityResources,
    ...ictResources,
    ...ictQuantityResources,
  ].forEach((r) => {
    findCatalogForHardcoded(r.id, r.label);
  });

  const dynamicPhysicalResources = catalogResources.filter(
    (r) =>
      !mappedCatalogIds.has(String(r.id)) &&
      r.category !== "ict" &&
      r.managedBy !== "ict" &&
      isResourceCompatibleWithVenue(r.name, selectedFacility)
  );
  const dynamicIctResources = catalogResources.filter(
    (r) =>
      !mappedCatalogIds.has(String(r.id)) &&
      (r.category === "ict" || r.managedBy === "ict") &&
      isResourceCompatibleWithVenue(r.name, selectedFacility)
  );

  const visiblePhysicalResources = physicalResources.filter((r) =>
    isResourceCompatibleWithVenue(r.id, selectedFacility)
  );
  const visibleQuantityResources = quantityResources.filter((r) =>
    isResourceCompatibleWithVenue(r.id, selectedFacility)
  );
  const visibleIctResources = ictResources.filter((r) =>
    isResourceCompatibleWithVenue(r.id, selectedFacility)
  );
  const visibleIctQuantityResources = ictQuantityResources.filter((r) =>
    isResourceCompatibleWithVenue(r.id, selectedFacility)
  );
  const hiddenByVenueLabels = selectedFacility
    ? [
      ...physicalResources,
      ...quantityResources,
      ...ictResources,
      ...ictQuantityResources,
    ]
      .filter((r) => !isResourceCompatibleWithVenue(r.id, selectedFacility))
      .map((r) => {
        const cat = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
        return cat?.name || r.label;
      })
    : [];
  const floorLayoutMandatory = requiresFloorLayout(selectedResources, selectedICT);

  const getAvailability = (id: string, label: string, catalogItem?: CatalogResourceItem | null) => {
    if (availableQuantities) {
      if (availableQuantities[id] !== undefined) return availableQuantities[id];
      if (catalogItem && availableQuantities[`db:${catalogItem.id}`] !== undefined) {
        return availableQuantities[`db:${catalogItem.id}`];
      }
      if (catalogItem && availableQuantities[catalogItem.name] !== undefined) {
        return availableQuantities[catalogItem.name];
      }
      if (availableQuantities[label] !== undefined) return availableQuantities[label];

      const mappedName = RESOURCE_ID_TO_DB_NAME[id];
      if (mappedName && availableQuantities[mappedName] !== undefined) {
        return availableQuantities[mappedName];
      }
      const aliasNorm =
        FRONTEND_TO_DB_NAME_ALIASES[normalizeResourceKey(label)] ||
        FRONTEND_TO_DB_NAME_ALIASES[normalizeResourceKey(id)];
      if (aliasNorm) {
        const matchedKey = Object.keys(availableQuantities).find(
          (k) => normalizeResourceKey(k) === aliasNorm
        );
        if (matchedKey !== undefined) return availableQuantities[matchedKey];
      }
    }

    if (catalogItem) {
      if (catalogItem.availableQuantity !== undefined) return catalogItem.availableQuantity;
      if (catalogItem.available !== undefined) return catalogItem.available;
      if (catalogItem.usableQuantity !== undefined) return catalogItem.usableQuantity;
      if (catalogItem.quantity !== undefined) return catalogItem.quantity;
    }

    return undefined;
  };

  const resolveFee = (id: string, label: string, catalogItem?: CatalogResourceItem | null) => {
    return (
      resourceFees?.[id] ??
      resourceFees?.[label] ??
      (catalogItem ? resourceFees?.[catalogItem.name] ?? resourceFees?.[`db:${catalogItem.id}`] : undefined) ??
      (catalogItem?.rentalFee ?? undefined)
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[#C41E3A] mb-1 font-semibold text-lg">Resources &amp; Equipment Allocation</h3>
        <p className="text-sm text-gray-500">
          Select standalone supplementary resources and ICT equipment.
        </p>
        {selectedFacility && hiddenByVenueLabels.length > 0 && (
          <div className="mt-2 p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
            <strong>Venue-Compatible Resource Filter ({selectedFacility}):</strong> Incompatible venue-locked items hidden: {hiddenByVenueLabels.join(", ")}.
          </div>
        )}
      </div>

      {/* Unified Permanent Venue Inclusions & Built-In Amenities */}
      {selectedFacility && (venueAmenities.length > 0 || facilityBundled) && (() => {
        const unifiedItems = venueAmenities.length > 0
          ? venueAmenities.map((amenity) => {
            const lower = amenity.name.toLowerCase();
            const matchedIdx = facilityBundled
              ? facilityBundled.items.findIndex((b) => {
                const full = (b.qty !== undefined ? `${b.qty} ${b.label}` : b.label).toLowerCase();
                const lbl = b.label.toLowerCase();
                return full === lower || lbl === lower || lower.includes(lbl) || lbl.includes(lower);
              })
              : -1;
            return {
              name: amenity.name,
              available: amenity.available,
              bundleIdx: matchedIdx >= 0 ? matchedIdx : null,
            };
          })
          : (facilityBundled?.items ?? []).map((item, idx) => ({
            name: item.label,
            available: !isBundledItemMarkedUnavailable(item.label, venueAmenities),
            bundleIdx: idx,
          }));

        return (
          <div className="bg-gradient-to-r from-rose-50/90 via-amber-50/50 to-white border border-rose-200/80 rounded-xl p-4 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="font-semibold text-sm text-[#C41E3A]">
                Permanent Venue Inclusions ({facilityBundled?.name || selectedFacility})
              </h4>
              <span className="text-[11px] font-medium bg-rose-100 text-[#C41E3A] px-2 py-0.5 rounded-full">
                {onToggleVenueAmenity ? "Included • Sent to Assigned Staff" : "Pre-Installed & Bundled"}
              </span>
            </div>
            <p className="text-xs text-gray-600">
              {onToggleVenueAmenity
                ? "These built-in items are permanently installed at this venue at no extra charge. Check the ones you need turned on, unlocked, or prepared by assigned staff. Unavailable items cannot be selected."
                : "The following equipment is permanently installed at this venue and included in your reservation at no extra charge:"}
            </p>

            {onToggleVenueAmenity ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {unifiedItems.map((item, idx) => {
                  const checked = Boolean(selectedVenueAmenities[item.name]);
                  const checkboxId = `venue-amenity-${idx}`;
                  const isExpanded = item.bundleIdx !== null && expandedBundleIdx === item.bundleIdx;
                  return (
                    <div
                      key={`${item.name}-${idx}`}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${!item.available
                        ? "bg-amber-50/70 border-amber-200 text-amber-800 opacity-80"
                        : checked
                          ? "bg-white border-[#C41E3A]/60 text-gray-900 shadow-2xs"
                          : "bg-white/90 border-rose-200/70 text-gray-700 hover:bg-white"
                        }`}
                    >
                      <label
                        htmlFor={checkboxId}
                        className={`flex items-center gap-2.5 flex-1 min-w-0 ${!item.available ? "cursor-not-allowed" : "cursor-pointer"
                          }`}
                      >
                        <Checkbox
                          id={checkboxId}
                          checked={item.available && checked}
                          disabled={!item.available}
                          onCheckedChange={() => {
                            if (item.available) {
                              onToggleVenueAmenity(item.name);
                            }
                          }}
                        />
                        <span className={!item.available ? "line-through truncate" : "font-medium truncate"}>
                          {item.name}
                        </span>
                      </label>
                      {!item.available ? (
                        <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                          Unavailable
                        </span>
                      ) : item.bundleIdx !== null ? (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => handleBundleChipClick(item.bundleIdx!)}
                          className={`shrink-0 text-[11px] leading-none font-medium px-2 py-1 rounded border transition-colors cursor-pointer ${isExpanded
                            ? "bg-rose-100 border-[#C41E3A] text-[#C41E3A]"
                            : "bg-rose-50/60 border-rose-200 text-gray-600 hover:bg-rose-100 hover:text-[#C41E3A]"
                            }`}
                        >
                          {isExpanded ? "Hide" : "Info"}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {unifiedItems.map((item, idx) => {
                  const expanded = item.bundleIdx !== null && expandedBundleIdx === item.bundleIdx;
                  return (
                    <button
                      type="button"
                      key={`${item.name}-${idx}`}
                      aria-expanded={expanded}
                      onClick={() => {
                        if (item.bundleIdx !== null) handleBundleChipClick(item.bundleIdx);
                      }}
                      className={`inline-flex items-center text-xs px-2.5 py-1 border rounded-md font-medium shadow-2xs cursor-pointer transition-colors ${!item.available
                        ? "bg-amber-50 border-amber-300 text-amber-900 line-through"
                        : expanded
                          ? "bg-rose-100 border-[#C41E3A] text-[#C41E3A]"
                          : "bg-white border-rose-200/80 text-gray-800 hover:bg-rose-50"
                        }`}
                    >
                      {item.name}
                      {!item.available ? " (Unavailable)" : ""}
                    </button>
                  );
                })}
              </div>
            )}

            {facilityBundled && expandedBundleIdx !== null && facilityBundled.items[expandedBundleIdx] && (() => {
              const item = facilityBundled.items[expandedBundleIdx];
              const res = bundleResolutions[expandedBundleIdx];
              const avail = res.catalogItem
                ? getAvailability(res.row?.id || String(res.catalogItem.id), res.row?.label || item.label, res.catalogItem)
                : res.row
                  ? getAvailability(res.row.id, res.row.label, null)
                  : undefined;
              return (
                <div data-testid="bundle-detail" className="bg-white border border-rose-200 rounded-lg p-3 text-xs text-gray-700 space-y-1">
                  <div className="font-semibold text-sm text-gray-900">{item.label}</div>
                  <div className="text-[#C41E3A] font-medium">Included in venue bundle - no extra charge</div>
                  {item.note && <div>Note: {item.note}</div>}
                  {avail !== undefined && (
                    <div>Live availability: {avail > 0 ? `${avail} available` : 'Not available'}</div>
                  )}
                  {res.catalogItem?.condition && <div>Condition: {res.catalogItem.condition}</div>}
                  {res.catalogItem?.managedBy && <div>Handled by: {String(res.catalogItem.managedBy).toUpperCase()}</div>}
                </div>
              );
            })()}
          </div>
        );
      })()}

      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6">
        {/* === Section III: Resources Needed === */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-2.5 h-2.5 rounded-full bg-green-600" />
            <h4 className="font-semibold text-sm uppercase tracking-wide text-green-800">
              RESOURCES NEEDED
            </h4>
          </div>

          <div className="border rounded-lg overflow-hidden">
            {/* Physical (single-count) */}
            {visiblePhysicalResources.map((r) => {
              const catItem = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
              const displayLabel = catItem?.name || r.label;
              return (
                <ResourceRow
                  key={r.id}
                  id={`resource-${r.id}`}
                  label={displayLabel}
                  checked={selectedResources[r.id] || false}
                  onToggle={() => handleResourceToggle(r.id)}
                  qty={resourceQuantities[r.id]}
                  onQtyChange={(v) =>
                    setResourceQuantities((prev) => ({ ...prev, [r.id]: v }))
                  }
                  unit={(r as any).unit}
                  availableQty={getAvailability(r.id, displayLabel, catItem)}
                  rentalFee={resolveFee(r.id, displayLabel, catItem)}
                  isGuest={currentUserRole === "guest"}
                  discontinuedNote={getDiscontinuedResourceNotice(r.id)}
                  location={catItem?.location}
                  notes={catItem?.notes}
                  condition={catItem?.condition}
                  {...bundleRowProps(r.id)}
                />
              );
            })}

            <div className="border-t border-gray-200" />

            {/* Quantity-based */}
            {visibleQuantityResources.map((r) => {
              const catItem = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
              const displayLabel = catItem?.name || r.label;
              const discontinuedNote = getDiscontinuedResourceNotice(r.id) || (isDiscontinuedResource(catItem?.name) ? getDiscontinuedResourceNotice(catItem?.name) : null);
              return (
                <ResourceRow
                  key={r.id}
                  id={`resource-${r.id}`}
                  label={displayLabel}
                  checked={selectedResources[r.id] || false}
                  onToggle={() => handleResourceToggle(r.id)}
                  qty={resourceQuantities[r.id]}
                  onQtyChange={(v) =>
                    setResourceQuantities((prev) => ({ ...prev, [r.id]: v }))
                  }
                  unit={r.unit}
                  availableQty={getAvailability(r.id, displayLabel, catItem)}
                  rentalFee={resolveFee(r.id, displayLabel, catItem)}
                  isGuest={currentUserRole === "guest"}
                  discontinuedNote={discontinuedNote}
                  location={catItem?.location}
                  notes={catItem?.notes}
                  condition={catItem?.condition}
                  {...bundleRowProps(r.id)}
                />
              );
            })}

            {/* Dynamic catalog physical resources added in Inventory Management */}
            {dynamicPhysicalResources.length > 0 && (
              <>
                <div className="border-t border-gray-200" />
                {dynamicPhysicalResources.map((item) => {
                  const dynKey = `db:${item.id}`;
                  return (
                    <ResourceRow
                      key={dynKey}
                      id={`resource-db-${item.id}`}
                      label={item.name}
                      checked={selectedResources[dynKey] || false}
                      onToggle={() => handleResourceToggle(dynKey)}
                      qty={resourceQuantities[dynKey]}
                      onQtyChange={(v) =>
                        setResourceQuantities((prev) => ({ ...prev, [dynKey]: v }))
                      }
                      unit="units"
                      availableQty={getAvailability(dynKey, item.name, item)}
                      rentalFee={resolveFee(dynKey, item.name, item)}
                      isGuest={currentUserRole === "guest"}
                      location={item.location}
                      notes={item.notes}
                      condition={item.condition}
                      {...bundleRowProps(dynKey)}
                    />
                  );
                })}
              </>
            )}

            <div className="border-t border-gray-200" />

            {/* Others (Pls. specify) */}
            <ResourceRow
              id="resource-other"
              label="Others (Pls. specify)"
              checked={selectedResources["other"] || false}
              onToggle={() => handleResourceToggle("other")}
            />
            {selectedResources["other"] && (
              <div className="px-3 pb-2 flex gap-2">
                <Input
                  placeholder="Specify other resource…"
                  value={otherResource}
                  onChange={(e) => setOtherResource(e.target.value)}
                  className="flex-1 h-8 text-sm"
                />
                <Input
                  type="text"
                  placeholder="Qty"
                  value={resourceQuantities["other"] || ""}
                  onChange={(e) =>
                    setResourceQuantities((prev) => ({
                      ...prev,
                      other: e.target.value,
                    }))
                  }
                  className="w-20 h-8 text-sm"
                />
              </div>
            )}
          </div>
        </div>

        {/* === Section IV: ICT Resources === */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />
              <h4 className="font-semibold text-sm uppercase tracking-wide text-blue-800">
                ICT RESOURCES
              </h4>
            </div>
            <span className="text-[11px] font-medium bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded">
              Min. 1-day advance notice to ICT Technical (Victor Sabroso / Noel Bañola)
            </span>
          </div>

          <div className="border rounded-lg overflow-hidden">
            {/* Single-count ICT */}
            {visibleIctResources.map((r) => {
              const catItem = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
              const displayLabel = catItem?.name || r.label;
              return (
                <ResourceRow
                  key={r.id}
                  id={`ict-${r.id}`}
                  label={displayLabel}
                  checked={selectedICT[r.id] || false}
                  onToggle={() => handleICTToggle(r.id)}
                  qty={ictQuantities[r.id]}
                  onQtyChange={(v) =>
                    setICTQuantities((prev) => ({ ...prev, [r.id]: v }))
                  }
                  unit="units"
                  availableQty={getAvailability(r.id, displayLabel, catItem)}
                  rentalFee={resolveFee(r.id, displayLabel, catItem)}
                  isGuest={currentUserRole === "guest"}
                  location={catItem?.location}
                  notes={catItem?.notes}
                  condition={catItem?.condition}
                  {...bundleRowProps(r.id)}
                />
              );
            })}

            <div className="border-t border-gray-200" />

            {/* Quantity-based ICT */}
            {visibleIctQuantityResources.map((r) => {
              const catItem = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
              const displayLabel = catItem?.name || r.label;
              return (
                <ResourceRow
                  key={r.id}
                  id={`ict-${r.id}`}
                  label={displayLabel}
                  checked={selectedICT[r.id] || false}
                  onToggle={() => handleICTToggle(r.id)}
                  qty={ictQuantities[r.id]}
                  onQtyChange={(v) =>
                    setICTQuantities((prev) => ({ ...prev, [r.id]: v }))
                  }
                  unit={r.unit}
                  availableQty={getAvailability(r.id, displayLabel, catItem)}
                  rentalFee={resolveFee(r.id, displayLabel, catItem)}
                  isGuest={currentUserRole === "guest"}
                  location={catItem?.location}
                  notes={catItem?.notes}
                  condition={catItem?.condition}
                  {...bundleRowProps(r.id)}
                />
              );
            })}

            {/* Dynamic catalog ICT resources added in Inventory Management */}
            {dynamicIctResources.length > 0 && (
              <>
                <div className="border-t border-gray-200" />
                {dynamicIctResources.map((item) => {
                  const dynKey = `db:${item.id}`;
                  return (
                    <ResourceRow
                      key={dynKey}
                      id={`ict-db-${item.id}`}
                      label={item.name}
                      checked={selectedICT[dynKey] || false}
                      onToggle={() => handleICTToggle(dynKey)}
                      qty={ictQuantities[dynKey]}
                      onQtyChange={(v) =>
                        setICTQuantities((prev) => ({ ...prev, [dynKey]: v }))
                      }
                      unit="units"
                      availableQty={getAvailability(dynKey, item.name, item)}
                      rentalFee={resolveFee(dynKey, item.name, item)}
                      isGuest={currentUserRole === "guest"}
                      location={item.location}
                      notes={item.notes}
                      condition={item.condition}
                      {...bundleRowProps(dynKey)}
                    />
                  );
                })}
              </>
            )}

            <div className="border-t border-gray-200" />

            {/* Others (Pls. specify) */}
            <ResourceRow
              id="ict-other"
              label="Others (Pls. specify)"
              checked={selectedICT["other"] || false}
              onToggle={() => handleICTToggle("other")}
            />
            {selectedICT["other"] && (
              <div className="px-3 pb-2 flex gap-2">
                <Input
                  placeholder="Specify other ICT equipment…"
                  value={otherICT}
                  onChange={(e) => setOtherICT(e.target.value)}
                  className="flex-1 h-8 text-sm"
                />
                <Input
                  type="text"
                  placeholder="Qty"
                  value={ictQuantities["other"] || ""}
                  onChange={(e) =>
                    setICTQuantities((prev) => ({
                      ...prev,
                      other: e.target.value,
                    }))
                  }
                  className="w-20 h-8 text-sm"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Estimated Fee Summary (Guests Only) ────────────────────────── */}
      {currentUserRole === 'guest' && (() => {
        const allSelected = { ...selectedResources, ...selectedICT };
        const allQtys = { ...resourceQuantities, ...ictQuantities };
        const allItems = [
          ...physicalResources.map((r) => ({ id: r.id, label: r.label })),
          ...quantityResources.map((r) => ({ id: r.id, label: r.label })),
          ...dynamicPhysicalResources.map((r) => ({ id: `db:${r.id}`, label: r.name, catalog: r })),
          ...ictResources.map((r) => ({ id: r.id, label: r.label })),
          ...ictQuantityResources.map((r) => ({ id: r.id, label: r.label })),
          ...dynamicIctResources.map((r) => ({ id: `db:${r.id}`, label: r.name, catalog: r })),
        ];
        const lineItems = allItems
          .map((r) => {
            const cat = (r as any).catalog || resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
            const displayLabel = cat?.name || r.label;
            const fee = resolveFee(r.id, displayLabel, cat) ?? 0;
            return { ...r, label: displayLabel, fee };
          })
          .filter((r) => allSelected[r.id] && r.fee > 0)
          .map((r) => {
            const qty = parseInt(allQtys[r.id] || '1', 10) || 1;
            return { label: r.label, qty, fee: r.fee, total: r.fee * qty };
          });
        const grandTotal = lineItems.reduce((s, i) => s + i.total, 0);
        if (lineItems.length === 0) return null;
        return (
          <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
            <p className="text-sm font-bold text-emerald-800 mb-2">💰 Estimated Rental Fee</p>
            <div className="space-y-1 text-sm text-emerald-700">
              {lineItems.map(item => (
                <div key={item.label} className="flex justify-between">
                  <span>{item.label} × {item.qty}</span>
                  <span className="font-semibold">₱{item.total.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-between mt-3 pt-2 border-t border-emerald-300 font-bold text-emerald-900">
              <span>Total Estimated Fee</span>
              <span>₱{grandTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span>
            </div>
            <p className="text-xs text-emerald-600 mt-2">* Final amount may vary. Payment instructions will be provided upon approval.</p>
          </div>
        );
      })()}

      {setLayoutFileUrl && setLayoutDescription && (
        <div className="pt-8 mt-8 border-t">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
            <h3 className="text-[#C41E3A] font-semibold">
              Layout of Tables and Chairs
              <span className="text-red-600 ml-1">*</span>
            </h3>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
              Mandatory
            </span>
          </div>
          <p className="text-sm text-gray-600 mb-6">
            A proposed floor layout (upload a layout file or provide an arrangement description of rows, columns, tables, and stage) is mandatory for all requests.
            <br />
            <span className="italic text-xs">
              (Please indicate the location of the stage, table placement, and rows/columns of chairs)
            </span>
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label
                htmlFor="layoutFile"
                className="font-semibold text-gray-700"
              >
                Upload Layout <span className="text-red-600">*</span>{" "}
                <span className="font-normal text-xs text-gray-500">(Upload OR describe on right)</span>
              </Label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center text-center hover:bg-gray-50 transition-colors">
                <Input
                  id="layoutFile"
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 5 * 1024 * 1024) {
                      toast.error("Floor layout file must be 5MB or smaller.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        setLayoutFileUrl(reader.result);
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                  accept="image/*,.pdf"
                />
                <Label
                  htmlFor="layoutFile"
                  className="cursor-pointer flex flex-col items-center"
                >
                  <svg
                    className="w-8 h-8 text-gray-400 mb-3"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                    />
                  </svg>
                  <span className="text-sm font-medium text-blue-600">
                    Click to upload a file
                  </span>
                  <span className="text-xs text-gray-500 mt-1">
                    PNG, JPG, or PDF (Max 5MB)
                  </span>
                  {layoutFileUrl && (
                    <span className="text-sm text-green-600 mt-2 font-semibold">
                      {layoutFileUrl.startsWith("data:")
                        ? "Attached: Floor layout file ready"
                        : `Attached: ${layoutFileUrl}`}
                    </span>
                  )}
                </Label>
              </div>
            </div>

            <div className="space-y-2 flex flex-col">
              <Label
                htmlFor="layoutDescription"
                className="font-semibold text-gray-700"
              >
                Layout Description{" "}
                <span className="font-normal text-xs text-gray-500">(Required if no file uploaded)</span>
              </Label>
              <textarea
                id="layoutDescription"
                className="flex-1 min-h-[120px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                placeholder="Describe how you want the tables, chairs, and stage arranged..."
                value={layoutDescription || ""}
                onChange={(e) => setLayoutDescription(e.target.value)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
