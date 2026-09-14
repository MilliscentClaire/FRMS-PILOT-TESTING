import { useState, useRef, useEffect } from "react";
import { Label } from "../ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Badge } from "../ui/badge";
import {
  Plus,
  Trash2,
  AlertTriangle,
  ChevronDown,
  Check,
  Search,
} from "lucide-react";
import {
  venueCategories,
  VENUE_MAX_PAX,
  CLASSROOM_BUILDINGS,
  CLASSROOM_ROOMS,
} from "./constants";

interface ClassroomEntry {
  id: string;
  building: string;
  room: string;
}

interface Step2Props {
  venueCategory: string;
  setVenueCategory: (val: string) => void;
  selectedVenue: string;
  setSelectedVenue: (val: string) => void;
  // Covered courts multi-select
  selectedCourts: string[];
  setSelectedCourts: (val: string[]) => void;
  // Classrooms multi-add
  classrooms: ClassroomEntry[];
  setClassrooms: (val: ClassroomEntry[]) => void;
  // Lobby / Grounds
  lobbyBldg: string;
  setLobbyBldg: (val: string) => void;
  frontBldg: string;
  setFrontBldg: (val: string) => void;
  expectedNumber: string;
  setExpectedNumber: (val: string) => void;
}

interface FacilityData {
  id: string;
  name: string;
  amenities?: string;
  bundledResources?: string;
}

// ── Searchable Dropdown (Combobox) ──────────────────────────────────────────
function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const filtered = options.filter((o) =>
    o.toLowerCase().includes(query.toLowerCase()),
  );

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center justify-between w-full h-10 px-3 border border-input rounded-md bg-background text-sm hover:border-[#C41E3A] transition-colors focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/30"
      >
        <span className={value ? "text-foreground" : "text-muted-foreground"}>
          {value || placeholder || "Select…"}
        </span>
        <ChevronDown className="w-4 h-4 text-gray-400 ml-2 flex-shrink-0" />
      </button>

      {open && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-md shadow-lg">
          <div className="flex items-center gap-2 p-2 border-b border-gray-100">
            <Search className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type to search…"
              className="flex-1 text-sm outline-none bg-transparent"
            />
          </div>
          <div className="max-h-48 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-2 text-sm text-gray-400 text-center">
                No results
              </div>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt);
                    setOpen(false);
                    setQuery("");
                  }}
                  className="flex items-center justify-between w-full px-3 py-2 text-sm hover:bg-rose-50 hover:text-[#C41E3A] transition-colors text-left"
                >
                  {opt}
                  {value === opt && (
                    <Check className="w-3.5 h-3.5 text-[#C41E3A]" />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Max-pax warning ──────────────────────────────────────────────────────────
function MaxPaxWarning({
  venueName,
  maxPax,
  expected,
}: {
  venueName: string;
  maxPax?: number;
  expected: string;
}) {
  const count = parseInt(expected);
  if (!maxPax || !count || count <= maxPax) return null;
  return (
    <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
      <span>
        <strong>{venueName}</strong> has a maximum capacity of{" "}
        <strong>{maxPax} pax</strong>. You entered <strong>{count}</strong> —
        please revise or select a larger venue.
      </span>
    </div>
  );
}

export function Step2VenueAttendees({
  venueCategory,
  setVenueCategory,
  selectedVenue,
  setSelectedVenue,
  selectedCourts,
  setSelectedCourts,
  classrooms,
  setClassrooms,
  lobbyBldg,
  setLobbyBldg,
  frontBldg,
  setFrontBldg,
  expectedNumber,
  setExpectedNumber,
}: Step2Props) {
  const [facilities, setFacilities] = useState<FacilityData[]>([]);

  useEffect(() => {
    fetch("/api/facilities")
      .then((res) => res.json())
      .then((data) => setFacilities(data))
      .catch((err) => console.error("Failed to fetch facilities", err));
  }, []);

  const cat = venueCategories.find((c) => c.value === venueCategory);

  // Classroom helpers
  const addClassroom = () =>
    setClassrooms([
      ...classrooms,
      { id: crypto.randomUUID(), building: "", room: "" },
    ]);
  const removeClassroom = (id: string) =>
    setClassrooms(classrooms.filter((c) => c.id !== id));
  const updateClassroom = (
    id: string,
    field: "building" | "room",
    val: string,
  ) =>
    setClassrooms(
      classrooms.map((c) => (c.id === id ? { ...c, [field]: val } : c)),
    );

  // Courts helpers
  const toggleCourt = (court: string) =>
    setSelectedCourts(
      selectedCourts.includes(court)
        ? selectedCourts.filter((c) => c !== court)
        : [...selectedCourts, court],
    );

  // Compute venue max pax limit and display name
  let maxPax: number | undefined = undefined;
  let venueNameForWarning = "";

  if (venueCategory === "court" && selectedCourts.length > 0) {
    maxPax = selectedCourts.reduce(
      (sum, court) => sum + (VENUE_MAX_PAX[court] || 0),
      0,
    );
    venueNameForWarning = selectedCourts.join(" & ");
  } else if (venueCategory === "classroom" && classrooms.length > 0) {
    const validClassrooms = classrooms.filter(
      (c) => c.building && c.room,
    ).length;
    if (validClassrooms > 0) {
      maxPax = validClassrooms * 50; // 50 pax per classroom
      venueNameForWarning = `${validClassrooms} Classroom(s)`;
    }
  } else if (venueCategory === "lobby" && lobbyBldg) {
    maxPax = 200; // Generic lobby limit
    venueNameForWarning = `${lobbyBldg} Lobby`;
  } else if (venueCategory === "grounds" && frontBldg) {
    maxPax = 1000; // Generic grounds limit
    venueNameForWarning = `Grounds fronting ${frontBldg}`;
  } else if (selectedVenue) {
    maxPax = VENUE_MAX_PAX[selectedVenue];
    venueNameForWarning = selectedVenue;
  }

  // Effect to clamp automatically if venue changes and expectedNumber exceeds the new max
  useEffect(() => {
    if (maxPax && expectedNumber) {
      const num = parseInt(expectedNumber);
      if (num > maxPax) {
        setExpectedNumber(maxPax.toString());
      }
    }
  }, [maxPax, expectedNumber, setExpectedNumber]);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[#C41E3A] mb-4">Venue &amp; Attendees</h3>
        <p className="text-sm text-gray-600 mb-6">
          Select the location and specify expected attendance
        </p>
      </div>

      {/* Venue Category */}
      <div className="space-y-2">
        <Label htmlFor="venueCategory">
          Venue Category <span className="text-red-600">*</span>
        </Label>
        <Select
          value={venueCategory}
          onValueChange={(v) => {
            setVenueCategory(v);
            setSelectedVenue("");
            setSelectedCourts([]);
            setClassrooms([
              { id: crypto.randomUUID(), building: "", room: "" },
            ]);
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select a category" />
          </SelectTrigger>
          <SelectContent>
            {venueCategories.map((category) => (
              <SelectItem key={category.value} value={category.value}>
                {category.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* ── Sports / Events / Academic — single searchable dropdown ── */}
      {cat && cat.singleSelect && cat.venues.length > 0 && (
        <div className="space-y-2">
          <Label>
            Specific Venue <span className="text-red-600">*</span>
          </Label>
          <SearchableSelect
            value={selectedVenue}
            onChange={setSelectedVenue}
            options={cat.venues}
            placeholder="Search venue…"
          />
          {selectedVenue && (
            <div className="space-y-3 mt-3">
              <p className="text-xs text-gray-500 flex items-center gap-1">
                Max capacity:&nbsp;
                <strong>
                  {VENUE_MAX_PAX[selectedVenue]?.toLocaleString() ?? "N/A"} pax
                </strong>
              </p>
              
              {(() => {
                const facilityProfile = facilities.find(f => f.name === selectedVenue);
                if (facilityProfile && (facilityProfile.amenities || facilityProfile.bundledResources)) {
                  let bundledItems = [];
                  try {
                    bundledItems = facilityProfile.bundledResources ? JSON.parse(facilityProfile.bundledResources) : [];
                  } catch(e) {}
                  
                  return (
                    <div className="bg-blue-50 border border-blue-100 p-4 rounded-lg mt-4">
                      <h4 className="text-sm font-semibold text-blue-900 mb-2 flex items-center gap-2">
                        <Check className="w-4 h-4 text-blue-600" />
                        Facility Profile & Amenities
                      </h4>
                      
                      {facilityProfile.amenities && (
                        <div className="mb-2">
                          <p className="text-xs font-medium text-blue-800">Included Amenities:</p>
                          <p className="text-sm text-blue-700">{facilityProfile.amenities}</p>
                        </div>
                      )}
                      
                      {bundledItems.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-blue-800 mb-1">Bundled Resources (Already included, no need to request):</p>
                          <ul className="list-disc list-inside text-sm text-blue-700 space-y-1">
                            {bundledItems.map((item: any, i: number) => (
                              <li key={i}>{item.quantity}x {item.resourceId.replace('dummy-', '').replace('-', ' ')}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                }
                return null;
              })()}
            </div>
          )}
        </div>
      )}

      {/* ── Covered Courts — checklist ── */}
      {venueCategory === "court" && (
        <div className="space-y-3 p-4 border rounded-lg bg-gray-50">
          <Label>
            Select Covered Court(s) <span className="text-red-600">*</span>
          </Label>
          <p className="text-xs text-gray-500">
            You may select both courts if needed.
          </p>
          <div className="space-y-2">
            {["Covered Court A", "Covered Court B"].map((court) => (
              <div key={court} className="flex items-center space-x-3">
                <Checkbox
                  id={`court-${court}`}
                  checked={selectedCourts.includes(court)}
                  onCheckedChange={() => toggleCourt(court)}
                />
                <label
                  htmlFor={`court-${court}`}
                  className="text-sm cursor-pointer flex-1"
                >
                  {court}
                  <span className="text-gray-400 ml-2">
                    (max {VENUE_MAX_PAX[court]?.toLocaleString()} pax)
                  </span>
                </label>
              </div>
            ))}
          </div>
          {selectedCourts.length > 0 && (
            <div className="flex gap-2 flex-wrap pt-1">
              {selectedCourts.map((c) => (
                <Badge key={c} className="bg-[#C41E3A] text-white">
                  {c}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Classroom — multi-add rows ── */}
      {venueCategory === "classroom" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>
              Classroom(s) <span className="text-red-600">*</span>
            </Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addClassroom}
              className="text-[#C41E3A] border-[#C41E3A]/40 hover:bg-rose-50 gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Classroom
            </Button>
          </div>

          <div className="space-y-2">
            {classrooms.map((cr, idx) => (
              <div
                key={cr.id}
                className="flex items-center gap-2 p-3 border rounded-lg bg-gray-50"
              >
                <span className="text-xs font-medium text-gray-500 w-5 flex-shrink-0">
                  {idx + 1}.
                </span>
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-gray-500">Building</Label>
                    <SearchableSelect
                      value={cr.building}
                      onChange={(v) => updateClassroom(cr.id, "building", v)}
                      options={CLASSROOM_BUILDINGS}
                      placeholder="Select building…"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-gray-500">Room No.</Label>
                    <SearchableSelect
                      value={cr.room}
                      onChange={(v) => updateClassroom(cr.id, "room", v)}
                      options={CLASSROOM_ROOMS}
                      placeholder="Select room…"
                    />
                  </div>
                </div>
                {classrooms.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeClassroom(cr.id)}
                    className="h-8 w-8 text-red-400 hover:bg-red-50 hover:text-red-600 flex-shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Lobby — searchable dropdown (building only, no floor) ── */}
      {venueCategory === "lobby" && (
        <div className="space-y-2">
          <Label>
            Lobby Building <span className="text-red-600">*</span>
          </Label>
          <SearchableSelect
            value={lobbyBldg}
            onChange={setLobbyBldg}
            options={CLASSROOM_BUILDINGS}
            placeholder="Search building…"
          />
        </div>
      )}

      {/* ── Grounds — searchable dropdown ── */}
      {venueCategory === "grounds" && (
        <div className="space-y-2">
          <Label>
            Grounds In Front of Building <span className="text-red-600">*</span>
          </Label>
          <SearchableSelect
            value={frontBldg}
            onChange={setFrontBldg}
            options={CLASSROOM_BUILDINGS}
            placeholder="Search building…"
          />
        </div>
      )}

      <hr className="my-4 border-gray-200" />

      {/* Expected Number */}
      <div className="space-y-2">
        <Label htmlFor="expectedNumber">
          Expected Number of Participants{" "}
          <span className="text-red-600">*</span>
        </Label>
        <Input
          id="expectedNumber"
          type="number"
          min="0"
          max={maxPax}
          value={expectedNumber}
          onChange={(e) => {
            const val = e.target.value;
            const num = parseInt(val);
            if (maxPax && num > maxPax) {
              setExpectedNumber(maxPax.toString());
            } else {
              setExpectedNumber(val);
            }
          }}
          placeholder="Number of participants"
        />
        <MaxPaxWarning
          venueName={venueNameForWarning}
          maxPax={maxPax}
          expected={expectedNumber}
        />
      </div>
    </div>
  );
}
