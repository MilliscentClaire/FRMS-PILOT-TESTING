// Step 3: Resources & ICT (GBM Sheet UNC-FM-GB-25)
// Only Section III (Resources Needed) and Section IV (ICT Resources)
// Equipment inventory table has been removed per GBM engineer direction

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
}

export const FACILITY_BUNDLED_INFO: Record<string, {
  name: string;
  bundledList: string[];
  lockedIds: string[];
}> = {
  'Sports Palace': {
    name: 'Sports Palace',
    bundledList: [
      '16 Hanging Speakers',
      'Integrated Sound System',
      'LED Wall',
      '6 Mako Fans',
      '2 Shotclocks & 2 Scoreboards',
      '2 Basketball Rings',
      '1 Flat Screen TV',
      'Permanent Stage',
      'Monobloc Chairs'
    ],
    lockedIds: ['soundSystem', 'ledWall', 'makoFan']
  },
  'Covered Court A': {
    name: 'Covered Court A',
    bundledList: [
      '2 Basketball Rings',
      '1 Bleacher Set',
      '1 Stage',
      'Scoreboard',
      'Monobloc Chairs'
    ],
    lockedIds: []
  },
  'Covered Court B': {
    name: 'Covered Court B',
    bundledList: [
      '2 Basketball Rings',
      '1 Bleacher Set',
      '1 Stage',
      'Scoreboard',
      'Monobloc Chairs'
    ],
    lockedIds: []
  },
  'Combined Covered Court': {
    name: 'Combined Covered Court A & B',
    bundledList: [
      '4 Basketball Rings',
      '2 Bleachers',
      '1 Stage',
      '2 Scoreboards',
      'Monobloc Chairs (up to 1,000 capacity)'
    ],
    lockedIds: []
  },
  'Student Pavilion': {
    name: 'Student Pavilion',
    bundledList: [
      '8 Aeratron Fans',
      '4 Ceiling Fans',
      '2 Flood Lights & Fluorescent Lights',
      '1 Mako Fan',
      'Permanent Stage',
      'Whiteboard',
      'Monobloc Chairs'
    ],
    lockedIds: ['aeratron', 'makoFan']
  },
  'Chapel': {
    name: 'University Chapel',
    bundledList: [
      '4 Wall Speakers',
      '1 Microphone',
      'Integrated Sound System',
      '5 Stand Fans',
      '2 Industrial Fans',
      '4 Wall Fans',
      'Fixed Church Pews'
    ],
    lockedIds: ['soundSystem', 'microphone']
  },
  'Social Hall': {
    name: 'Social Hall',
    bundledList: [
      'Built-in Stage',
      'Approx. 150 Monobloc Chairs',
      'Air-conditioning Units',
      'Dedicated Rostrum [RP]'
    ],
    lockedIds: ['aircon', 'rostrum']
  },
  'E-Library': {
    name: 'University E-Library',
    bundledList: [
      '5 Air-Conditioning Units',
      '8 Wall Fans',
      'Reading Tables & Chairs',
      'Assigned Security Personnel'
    ],
    lockedIds: ['aircon']
  }
};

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
  isLocked?: boolean;
}) {
  return (
    <div className={`flex items-center gap-3 py-2.5 px-3 border-b border-gray-100 last:border-0 transition-colors ${isLocked ? 'bg-gray-50 opacity-75' : 'hover:bg-gray-50'
      }`}>
      <Checkbox
        id={id}
        checked={checked || isLocked}
        onCheckedChange={isLocked ? undefined : onToggle}
        className={`flex-shrink-0 ${isLocked ? 'cursor-not-allowed opacity-60' : ''}`}
        disabled={availableQty === 0 || isLocked}
      />
      <div className="flex-1 min-w-0">
        <label
          htmlFor={id}
          className={`text-sm select-none ${isLocked ? 'text-gray-400 cursor-not-allowed' : 'cursor-pointer'
            } ${availableQty === 0 && !isLocked ? 'text-gray-400' : ''}`}
        >
          {label}
        </label>
        {isLocked && (
          <span className="ml-2 inline-flex items-center text-xs font-semibold text-gray-500 bg-gray-100 border border-gray-200 px-1.5 py-0.5 rounded">
            Included with venue
          </span>
        )}
        {!isLocked && availableQty !== undefined && (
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
      {unit && (
        <div className="w-36 flex-shrink-0 flex flex-col justify-center">
          {checked ? (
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
}: Step3Props) {
  // Find facility profile
  const matchedFacilityKey = Object.keys(FACILITY_BUNDLED_INFO).find((k) =>
    selectedFacility && selectedFacility.toLowerCase().includes(k.toLowerCase())
  );
  const facilityBundled = matchedFacilityKey
    ? FACILITY_BUNDLED_INFO[matchedFacilityKey]
    : null;

  const effectiveLockedIds = new Set(bundledResourceIds);
  if (facilityBundled) {
    facilityBundled.lockedIds.forEach((id) => effectiveLockedIds.add(id));
  }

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
    (r) => !mappedCatalogIds.has(String(r.id)) && r.category !== "ict" && r.managedBy !== "ict"
  );
  const dynamicIctResources = catalogResources.filter(
    (r) => !mappedCatalogIds.has(String(r.id)) && (r.category === "ict" || r.managedBy === "ict")
  );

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
      </div>

      {/* Permanent Venue Bundled Amenities Banner */}
      {facilityBundled && (
        <div className="bg-gradient-to-r from-rose-50/90 via-amber-50/60 to-white border border-rose-200/70 rounded-xl p-4 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h4 className="font-semibold text-sm text-[#C41E3A]">
                Permanent Venue Inclusions ({facilityBundled.name})
              </h4>
            </div>
            <span className="text-[11px] font-medium bg-rose-100 text-[#C41E3A] px-2 py-0.5 rounded-full">
              Pre-Installed &amp; Bundled
            </span>
          </div>
          <p className="text-xs text-gray-600">
            The following equipment is permanently installed at this venue and included in your reservation at no extra charge:
          </p>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {facilityBundled.bundledList.map((item, idx) => (
              <span
                key={idx}
                className="inline-flex items-center text-xs px-2.5 py-1 bg-white border border-rose-200/80 text-gray-800 rounded-md font-medium shadow-2xs"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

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
            {physicalResources.map((r) => {
              const catItem = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
              return (
                <ResourceRow
                  key={r.id}
                  id={`resource-${r.id}`}
                  label={r.label}
                  checked={selectedResources[r.id] || false}
                  onToggle={() => handleResourceToggle(r.id)}
                  qty={resourceQuantities[r.id]}
                  onQtyChange={(v) =>
                    setResourceQuantities((prev) => ({ ...prev, [r.id]: v }))
                  }
                  unit={(r as any).unit}
                  availableQty={getAvailability(r.id, r.label, catItem)}
                  rentalFee={resolveFee(r.id, r.label, catItem)}
                  isGuest={currentUserRole === "guest"}
                  isLocked={effectiveLockedIds.has(r.id)}
                />
              );
            })}

            <div className="border-t border-gray-200" />

            {/* Quantity-based */}
            {quantityResources.map((r) => {
              const catItem = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
              return (
                <ResourceRow
                  key={r.id}
                  id={`resource-${r.id}`}
                  label={r.label}
                  checked={selectedResources[r.id] || false}
                  onToggle={() => handleResourceToggle(r.id)}
                  qty={resourceQuantities[r.id]}
                  onQtyChange={(v) =>
                    setResourceQuantities((prev) => ({ ...prev, [r.id]: v }))
                  }
                  unit={r.unit}
                  availableQty={getAvailability(r.id, r.label, catItem)}
                  rentalFee={resolveFee(r.id, r.label, catItem)}
                  isGuest={currentUserRole === "guest"}
                  isLocked={effectiveLockedIds.has(r.id)}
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
          <div className="flex items-center gap-2 mb-1">
            <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />
            <h4 className="font-semibold text-sm uppercase tracking-wide text-blue-800">
              ICT RESOURCES
            </h4>
          </div>

          <div className="border rounded-lg overflow-hidden">
            {/* Single-count ICT */}
            {ictResources.map((r) => {
              const catItem = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
              return (
                <ResourceRow
                  key={r.id}
                  id={`ict-${r.id}`}
                  label={r.label}
                  checked={selectedICT[r.id] || false}
                  onToggle={() => handleICTToggle(r.id)}
                  qty={ictQuantities[r.id]}
                  onQtyChange={(v) =>
                    setICTQuantities((prev) => ({ ...prev, [r.id]: v }))
                  }
                  unit="units"
                  availableQty={getAvailability(r.id, r.label, catItem)}
                  rentalFee={resolveFee(r.id, r.label, catItem)}
                  isGuest={currentUserRole === "guest"}
                  isLocked={effectiveLockedIds.has(r.id)}
                />
              );
            })}

            <div className="border-t border-gray-200" />

            {/* Quantity-based ICT */}
            {ictQuantityResources.map((r) => {
              const catItem = resolveResourceRecord(r.id, catalogResources) || resolveResourceRecord(r.label, catalogResources);
              return (
                <ResourceRow
                  key={r.id}
                  id={`ict-${r.id}`}
                  label={r.label}
                  checked={selectedICT[r.id] || false}
                  onToggle={() => handleICTToggle(r.id)}
                  qty={ictQuantities[r.id]}
                  onQtyChange={(v) =>
                    setICTQuantities((prev) => ({ ...prev, [r.id]: v }))
                  }
                  unit={r.unit}
                  availableQty={getAvailability(r.id, r.label, catItem)}
                  rentalFee={resolveFee(r.id, r.label, catItem)}
                  isGuest={currentUserRole === "guest"}
                  isLocked={effectiveLockedIds.has(r.id)}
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
            const fee = resolveFee(r.id, r.label, cat) ?? 0;
            return { ...r, fee };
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
          <h3 className="text-[#C41E3A] mb-4">Layout of Tables and Chairs</h3>
          <p className="text-sm text-gray-600 mb-6">
            In case there is a prescribed arrangement of the requested
            facilities, please attach a proposed layout or describe it below.
            <br />
            <span className="italic text-xs">
              (Please indicate the location of the stage if applicable)
            </span>
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label
                htmlFor="layoutFile"
                className="font-semibold text-gray-700"
              >
                Upload Layout (Optional)
              </Label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center text-center hover:bg-gray-50 transition-colors">
                <Input
                  id="layoutFile"
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setLayoutFileUrl(file.name); // Using filename for prototype simulation
                    }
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
                      Attached: {layoutFileUrl}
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
                Layout Description (Optional)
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
