import { useState, useRef, useEffect } from 'react';
import { fetchWithAuth } from '../../lib/apiClient';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { Badge } from '../ui/badge';
import { Plus, Trash2, AlertTriangle, ChevronDown, Check, Search, Sparkles, Calendar as CalendarIcon, Building2 } from 'lucide-react';
import { venueCategories, VENUE_MAX_PAX, CLASSROOM_BUILDINGS, CLASSROOM_ROOMS } from './constants';
import { formatConflictMessage, type ConflictDetail } from '../../lib/conflictUtils';
import { parseFacilityAmenities } from '../../lib/amenityUtils';
import { FacilityImageGallery } from '../FacilityImageGallery';

interface ClassroomEntry { id: string; building: string; room: string; }

interface FacilityProfile {
  name: string;
  type?: string;
  capacity: number;
  isAvailable?: boolean;
  facilityStatus?: string;
  description?: string;
  amenities?: string;
  imageUrl?: string;
  socialMediaUrl?: string;
}

interface SuggestedVenue {
  id: string | number;
  name: string;
  capacity: number;
  type: string;
  rentalFee?: number | null;
}

interface SuggestedDateOption {
  shiftDays: number;
  dates: string[];
  label: string;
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
  conflict?: ConflictDetail | null;
  checkVenueConflict?: (venueName: string) => ConflictDetail | null;
  selectedDates?: Date[];
  dateTimes?: Record<string, { start: string; end: string }>;
  timeStart?: string;
  timeEnd?: string;
  facilityName?: string;
  onApplySuggestedDates?: (isoDates: string[]) => void;
  canVipOverride?: boolean;
  isVipException?: boolean;
  vipAuthority?: string;
  vipOverrideConflict?: boolean;
  setVipOverrideConflict?: (val: boolean) => void;
  vipOverrideReason?: string;
  setVipOverrideReason?: (val: string) => void;
}

// ── Searchable Dropdown (Combobox) ──────────────────────────────────────────
function SearchableSelect({
  value, onChange, options, placeholder, checkConflict
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  checkConflict?: (v: string) => ConflictDetail | null;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  const filtered = options.filter(o => o.toLowerCase().includes(query.toLowerCase()));

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex items-center justify-between w-full h-10 px-3 border border-input rounded-md bg-background text-sm hover:border-[#C41E3A] transition-colors focus:outline-none focus:ring-2 focus:ring-[#C41E3A]/30"
      >
        <span className={value ? 'text-foreground' : 'text-muted-foreground'}>
          {value || placeholder || 'Select…'}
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
              onChange={e => setQuery(e.target.value)}
              placeholder="Type to search…"
              className="flex-1 text-sm outline-none bg-transparent"
            />
          </div>
          <div className="max-h-48 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-2 text-sm text-gray-400 text-center">No results</div>
            ) : filtered.map(opt => {
              const optConflict = checkConflict ? checkConflict(opt) : null;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => { onChange(opt); setOpen(false); setQuery(''); }}
                  className="flex items-center justify-between w-full px-3 py-2 text-sm hover:bg-rose-50 hover:text-[#C41E3A] transition-colors text-left"
                >
                  <span>{opt}</span>
                  <span className="flex items-center gap-1.5">
                    {optConflict && (
                      <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                        Booked ({optConflict.existingStart}–{optConflict.existingEnd})
                      </span>
                    )}
                    {value === opt && <Check className="w-3.5 h-3.5 text-[#C41E3A]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Max-pax warning ──────────────────────────────────────────────────────────
function MaxPaxWarning({ venueName, maxPax, expected }: { venueName: string; maxPax?: number; expected: string }) {
  const count = parseInt(expected);
  if (!maxPax || !count || count <= maxPax) return null;
  return (
    <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
      <span>
        <strong>{venueName}</strong> has a maximum capacity of <strong>{maxPax} pax</strong>. 
        You entered <strong>{count}</strong> — please revise or select a larger venue.
      </span>
    </div>
  );
}

export function Step2VenueAttendees({
  venueCategory, setVenueCategory,
  selectedVenue, setSelectedVenue,
  selectedCourts, setSelectedCourts,
  classrooms, setClassrooms,
  lobbyBldg, setLobbyBldg,
  frontBldg, setFrontBldg,
  expectedNumber, setExpectedNumber,
  conflict,
  checkVenueConflict,
  selectedDates = [],
  dateTimes = {},
  timeStart = '',
  timeEnd = '',
  facilityName = '',
  onApplySuggestedDates,
  canVipOverride = false,
  isVipException = false,
  vipAuthority = '',
  vipOverrideConflict = false,
  setVipOverrideConflict,
  vipOverrideReason = '',
  setVipOverrideReason,
}: Step2Props) {

  const cat = venueCategories.find(c => c.value === venueCategory);
  const [facilities, setFacilities] = useState<FacilityProfile[]>([]);
  const [suggestions, setSuggestions] = useState<{ venues: SuggestedVenue[]; dates: SuggestedDateOption[] }>({
    venues: [],
    dates: [],
  });
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  useEffect(() => {
    const loadFacilities = async () => {
      try {
        const res = await fetchWithAuth('/api/facilities');
        if (res.ok) {
          const data = await res.json();
          setFacilities(data);
        }
      } catch (err) {
        console.error('Failed to load facilities', err);
      }
    };
    loadFacilities();
  }, []);

  const activeFacilities = facilities.filter(
    f => f.isAvailable !== false && (!f.facilityStatus || f.facilityStatus === 'available')
  );
  const unavailableFacilitiesInCat = facilities.filter(
    f =>
      (f.isAvailable === false || (f.facilityStatus && f.facilityStatus !== 'available')) &&
      (!venueCategory || (f.type || '').toLowerCase() === venueCategory.toLowerCase())
  );

  const getFacilitiesByType = (type: string) =>
    activeFacilities.filter(f => (f.type || '').toLowerCase() === type.toLowerCase()).map(f => f.name);

  const getVenueMaxPax = (name: string, fallback?: number) => {
    const match = activeFacilities.find(f => f.name.toLowerCase() === name.toLowerCase());
    if (match && match.capacity > 0) return match.capacity;
    if (VENUE_MAX_PAX[name] !== undefined) return VENUE_MAX_PAX[name];
    return fallback;
  };

  const singleSelectVenueOptions =
    venueCategory === 'sports'
      ? activeFacilities
          .filter(f => (f.type || '').toLowerCase() === 'sports' && !f.name.toLowerCase().includes('covered court'))
          .map(f => f.name)
      : getFacilitiesByType(venueCategory);
  const courtOptions = activeFacilities
    .filter(f => {
      const t = (f.type || '').toLowerCase();
      return t === 'court' || (t === 'sports' && f.name.toLowerCase().includes('covered court'));
    })
    .map(f => f.name);
  const classroomBuildingOptions = getFacilitiesByType('classroom');
  const lobbyBuildingOptions = getFacilitiesByType('lobby');
  const groundsBuildingOptions = getFacilitiesByType('grounds');

  // Classroom helpers
  const addClassroom = () => setClassrooms([...classrooms, { id: crypto.randomUUID(), building: '', room: '' }]);
  const removeClassroom = (id: string) => setClassrooms(classrooms.filter(c => c.id !== id));
  const updateClassroom = (id: string, field: 'building' | 'room', val: string) =>
    setClassrooms(classrooms.map(c => c.id === id ? { ...c, [field]: val } : c));

  // Courts helpers
  const toggleCourt = (court: string) =>
    setSelectedCourts(selectedCourts.includes(court)
      ? selectedCourts.filter(c => c !== court)
      : [...selectedCourts, court]);

  // Compute venue max pax limit and display name
  let maxPax: number | undefined = undefined;
  let venueNameForWarning = '';

  if (venueCategory === 'court' && selectedCourts.length > 0) {
    maxPax = selectedCourts.reduce((sum, court) => sum + (getVenueMaxPax(court, 0) || 0), 0);
    venueNameForWarning = selectedCourts.join(' & ');
  } else if (venueCategory === 'classroom' && classrooms.length > 0) {
    const validClassrooms = classrooms.filter(c => c.building && c.room).length;
    if (validClassrooms > 0) {
      maxPax = validClassrooms * 50; // 50 pax per classroom
      venueNameForWarning = `${validClassrooms} Classroom(s)`;
    }
  } else if (venueCategory === 'lobby' && lobbyBldg) {
    maxPax = getVenueMaxPax(lobbyBldg, 200); // Dynamic or generic lobby limit
    venueNameForWarning = lobbyBldg.toLowerCase().includes('lobby') ? lobbyBldg : `${lobbyBldg} Lobby`;
  } else if (venueCategory === 'grounds' && frontBldg) {
    maxPax = getVenueMaxPax(frontBldg, 1000); // Dynamic or generic grounds limit
    venueNameForWarning = frontBldg.toLowerCase().includes('grounds') ? frontBldg : `Grounds fronting ${frontBldg}`;
  } else if (selectedVenue) {
    maxPax = getVenueMaxPax(selectedVenue);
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

  // Fetch smart venue & date suggestions whenever a schedule conflict is detected
  const activeFacilityName = facilityName || venueNameForWarning || selectedVenue;
  const serializedDates = JSON.stringify(selectedDates.map(d => d.toISOString()));
  const serializedDateTimes = JSON.stringify(dateTimes);

  useEffect(() => {
    if (!conflict || !activeFacilityName || selectedDates.length === 0) {
      setSuggestions({ venues: [], dates: [] });
      setLoadingSuggestions(false);
      return;
    }

    let cancelled = false;
    const fetchSuggestions = async () => {
      setLoadingSuggestions(true);
      try {
        const firstDate = selectedDates[0];
        const lastDate = selectedDates[selectedDates.length - 1];
        const startStr = dateTimes[firstDate.toDateString()]?.start || timeStart || '00:00';
        const endStr = dateTimes[lastDate.toDateString()]?.end || timeEnd || '23:59';

        const startObj = new Date(firstDate.getTime());
        startObj.setHours(parseInt(startStr.split(':')[0] || '0', 10), parseInt(startStr.split(':')[1] || '0', 10), 0, 0);
        const endObj = new Date(lastDate.getTime());
        endObj.setHours(parseInt(endStr.split(':')[0] || '0', 10), parseInt(endStr.split(':')[1] || '0', 10), 0, 0);

        const params = new URLSearchParams({
          facilityName: activeFacilityName,
          dates: serializedDates,
          dateTimes: serializedDateTimes,
          timeStart: startObj.toISOString(),
          timeEnd: endObj.toISOString(),
          attendees: expectedNumber || '0',
        });

        const res = await fetchWithAuth(`/api/suggestions?${params.toString()}`);
        if (!res.ok) {
          if (!cancelled) setSuggestions({ venues: [], dates: [] });
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setSuggestions({
            venues: Array.isArray(data.venues) ? data.venues : [],
            dates: Array.isArray(data.dates) ? data.dates : [],
          });
        }
      } catch (err) {
        console.error('Failed to load smart suggestions', err);
        if (!cancelled) setSuggestions({ venues: [], dates: [] });
      } finally {
        if (!cancelled) setLoadingSuggestions(false);
      }
    };

    fetchSuggestions();
    return () => {
      cancelled = true;
    };
  }, [conflict, activeFacilityName, serializedDates, serializedDateTimes, timeStart, timeEnd, expectedNumber]);

  const handleSwitchVenue = (venue: SuggestedVenue) => {
    const t = (venue.type || '').toLowerCase();
    if (t === 'court' || (t === 'sports' && venue.name.toLowerCase().includes('covered court'))) {
      setVenueCategory('court');
      setSelectedCourts([venue.name]);
      setSelectedVenue('');
    } else if (t === 'lobby') {
      setVenueCategory('lobby');
      setLobbyBldg(venue.name);
      setSelectedVenue('');
    } else if (t === 'grounds') {
      setVenueCategory('grounds');
      setFrontBldg(venue.name);
      setSelectedVenue('');
    } else {
      setVenueCategory(t || 'events');
      setSelectedCourts([]);
      setSelectedVenue(venue.name);
    }
  };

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
        <Select value={venueCategory} onValueChange={v => {
          setVenueCategory(v);
          setSelectedVenue('');
          setSelectedCourts([]);
          setClassrooms([{ id: crypto.randomUUID(), building: '', room: '' }]);
        }}>
          <SelectTrigger>
            <SelectValue placeholder="Select a category" />
          </SelectTrigger>
          <SelectContent>
            {venueCategories.map(category => (
              <SelectItem key={category.value} value={category.value}>
                {category.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* ── Sports / Events / Academic — single searchable dropdown ── */}
      {cat && cat.singleSelect && !['classroom', 'lobby', 'grounds', 'court'].includes(venueCategory) && (
        <div className="space-y-2">
          <Label>Specific Venue <span className="text-red-600">*</span></Label>
          <SearchableSelect
            value={selectedVenue}
            onChange={setSelectedVenue}
            options={singleSelectVenueOptions}
            placeholder="Search venue…"
            checkConflict={checkVenueConflict}
          />
          {selectedVenue && (
            <p className="text-xs text-gray-500 flex items-center gap-1">
              Max capacity:&nbsp;
              <strong>{getVenueMaxPax(selectedVenue)?.toLocaleString() ?? 'N/A'} pax</strong>
            </p>
          )}
          {/* Venue Profile Display */}
          {selectedVenue && facilities.find(f => f.name === selectedVenue) && (
            <div className="mt-4 border rounded-lg overflow-hidden bg-white shadow-sm flex flex-col sm:flex-row">
              {facilities.find(f => f.name === selectedVenue)?.imageUrl && (
                <FacilityImageGallery
                  imageUrl={facilities.find(f => f.name === selectedVenue)?.imageUrl}
                  alt={selectedVenue}
                  className="sm:w-1/3 bg-gray-100"
                  imgClassName="w-full h-full object-cover min-h-[120px]"
                />
              )}
              <div className="p-4 sm:w-2/3">
                <h4 className="font-semibold text-gray-900 mb-1">{selectedVenue}</h4>
                {facilities.find(f => f.name === selectedVenue)?.description && (
                  <p className="text-sm text-gray-600 mb-3 leading-relaxed">
                    {facilities.find(f => f.name === selectedVenue)?.description}
                  </p>
                )}
                {(() => {
                  const parsedAmenities = parseFacilityAmenities(
                    facilities.find(f => f.name === selectedVenue)?.amenities,
                  );
                  if (parsedAmenities.length === 0) return null;
                  const unavailableList = parsedAmenities.filter(a => !a.available);
                  return (
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">
                        Available Amenities
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {parsedAmenities.map((amenity, i) => (
                          <Badge
                            key={`${amenity.name}-${i}`}
                            variant="secondary"
                            className={`font-normal text-xs ${
                              amenity.available
                                ? 'bg-gray-100 text-gray-700'
                                : 'bg-amber-50 text-amber-800 border border-amber-300 line-through'
                            }`}
                          >
                            {amenity.available ? amenity.name : `${amenity.name} (Unavailable)`}
                          </Badge>
                        ))}
                      </div>
                      {unavailableList.length > 0 && (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                          <strong>Notice:</strong> Currently unavailable in this venue:{' '}
                          {unavailableList.map(a => a.name).join(', ')}. You may request portable equipment in Step 3 if needed.
                        </p>
                      )}
                    </div>
                  );
                })()}
                {facilities.find(f => f.name === selectedVenue)?.socialMediaUrl && (
                  <div className="mt-3 pt-2 border-t border-gray-100">
                    <a
                      href={facilities.find(f => f.name === selectedVenue)?.socialMediaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[#C41E3A] hover:underline inline-flex items-center gap-1"
                    >
                      View Official Venue Page &amp; Photos ↗
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Covered Courts — checklist ── */}
      {venueCategory === 'court' && (
        <div className="space-y-3 p-4 border rounded-lg bg-gray-50">
          <Label>Select Covered Court(s) <span className="text-red-600">*</span></Label>
          <p className="text-xs text-gray-500">You may select both courts if needed.</p>
          <div className="space-y-2">
            {courtOptions.map(court => {
              const courtConflict = checkVenueConflict ? checkVenueConflict(court) : null;
              return (
                <div key={court} className="flex items-center space-x-3">
                  <Checkbox
                    id={`court-${court}`}
                    checked={selectedCourts.includes(court)}
                    onCheckedChange={() => toggleCourt(court)}
                  />
                  <label htmlFor={`court-${court}`} className="text-sm cursor-pointer flex-1 flex items-center justify-between">
                    <span>
                      {court}
                      {getVenueMaxPax(court) !== undefined && (
                        <span className="text-gray-400 ml-2">
                          (max {getVenueMaxPax(court)?.toLocaleString()} pax)
                        </span>
                      )}
                    </span>
                    {courtConflict && (
                      <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                        Booked ({courtConflict.existingStart}–{courtConflict.existingEnd})
                      </span>
                    )}
                  </label>
                </div>
              );
            })}
          </div>
          {selectedCourts.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex gap-2 flex-wrap">
                {selectedCourts.map(c => (
                  <Badge key={c} className="bg-[#C41E3A] text-white">{c}</Badge>
                ))}
              </div>
              {selectedCourts.map((courtName) => {
                const courtProfile = facilities.find(
                  (f) => f.name.trim().toLowerCase() === courtName.trim().toLowerCase(),
                );
                if (!courtProfile) return null;
                const parsedAmenities = parseFacilityAmenities(courtProfile.amenities);
                return (
                  <div
                    key={`profile-${courtName}`}
                    className="border rounded-lg overflow-hidden bg-white shadow-sm flex flex-col sm:flex-row"
                  >
                    {courtProfile.imageUrl && (
                      <FacilityImageGallery
                        imageUrl={courtProfile.imageUrl}
                        alt={courtProfile.name}
                        className="sm:w-1/3 bg-gray-100"
                        imgClassName="w-full h-full object-cover min-h-[120px]"
                      />
                    )}
                    <div className={`p-4 ${courtProfile.imageUrl ? 'sm:w-2/3' : 'w-full'}`}>
                      <h4 className="font-semibold text-gray-900 mb-1">{courtProfile.name}</h4>
                      {courtProfile.description && (
                        <p className="text-sm text-gray-600 mb-3 leading-relaxed">
                          {courtProfile.description}
                        </p>
                      )}
                      {parsedAmenities.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Amenities</span>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {parsedAmenities.map((amenity, idx) => (
                              <Badge
                                key={`${courtName}-amenity-${idx}`}
                                variant="secondary"
                                className={
                                  amenity.available
                                    ? 'text-xs font-normal bg-gray-100 text-gray-700'
                                    : 'text-xs font-normal bg-amber-50 text-amber-800 border border-amber-300 line-through'
                                }
                              >
                                {amenity.name}{!amenity.available ? ' (Unavailable)' : ''}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      {courtProfile.socialMediaUrl && (
                        <div className="mt-3 pt-2 border-t border-gray-100">
                          <a
                            href={courtProfile.socialMediaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#C41E3A] hover:underline"
                          >
                            View Official Venue Page &amp; Photos ↗
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Classroom — multi-add rows ── */}
      {venueCategory === 'classroom' && (
        <div className="space-y-3">
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
            <strong>Office of the Registrar Coordination:</strong> Because classrooms serve primarily as instructional learning rooms, classroom requests are endorsed by GBMO to the Office of the Registrar to verify room vacancies.
          </div>
          <div className="flex items-center justify-between">
            <Label>Classroom(s) <span className="text-red-600">*</span></Label>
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
              <div key={cr.id} className="flex items-center gap-2 p-3 border rounded-lg bg-gray-50">
                <span className="text-xs font-medium text-gray-500 w-5 flex-shrink-0">{idx + 1}.</span>
                <div className="flex-1 grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-gray-500">Building</Label>
                    <SearchableSelect
                      value={cr.building}
                      onChange={v => updateClassroom(cr.id, 'building', v)}
                      options={classroomBuildingOptions}
                      placeholder="Select building…"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-gray-500">Room No.</Label>
                    <SearchableSelect
                      value={cr.room}
                      onChange={v => updateClassroom(cr.id, 'room', v)}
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
      {venueCategory === 'lobby' && (
        <div className="space-y-2">
          <Label>Lobby Building <span className="text-red-600">*</span></Label>
          <SearchableSelect
            value={lobbyBldg}
            onChange={setLobbyBldg}
            options={lobbyBuildingOptions}
            placeholder="Search building…"
            checkConflict={checkVenueConflict}
          />
        </div>
      )}

      {/* ── Grounds — searchable dropdown ── */}
      {venueCategory === 'grounds' && (
        <div className="space-y-2">
          <Label>Grounds In Front of Building <span className="text-red-600">*</span></Label>
          <SearchableSelect
            value={frontBldg}
            onChange={setFrontBldg}
            options={groundsBuildingOptions}
            placeholder="Search building…"
            checkConflict={checkVenueConflict}
          />
        </div>
      )}

      {/* Schedule Conflict Warning Banner */}
      {unavailableFacilitiesInCat.length > 0 && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            Unavailable / Non-Functional Facilities Excluded from Selection:
          </p>
          <p>
            {unavailableFacilitiesInCat.map(f => `${f.name} (${f.facilityStatus === 'non_functional' ? 'Non-Functional / Under Repair' : 'Unavailable'})`).join(', ')}
          </p>
        </div>
      )}

      {conflict && (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900">Venue Unavailable (Schedule Conflict)</p>
              <p className="mt-0.5">{formatConflictMessage(conflict)}</p>
              {canVipOverride && !isVipException && (
                <p className="mt-1.5 text-xs text-red-700 font-medium">
                  VPAA / GBMO Authority: Enable the VIP / Higher Authority Immediate Event Exception in Step 1 if you need to override and displace this approved booking.
                </p>
              )}
            </div>
          </div>

          {canVipOverride && isVipException && setVipOverrideConflict && setVipOverrideReason && (
            <div className="p-4 bg-rose-50/90 border border-rose-300 rounded-lg space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-semibold text-[#C41E3A]">
                  VIP / Higher Authority Conflict Override
                </p>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-[#C41E3A] border border-rose-200">
                  {vipAuthority || 'VPAA / GBMO Authority'}
                </span>
              </div>
              <div className="text-xs text-gray-700 bg-white/80 border border-rose-200/80 rounded-md p-2.5 space-y-0.5">
                <p>
                  <span className="font-semibold text-gray-900">Conflicting Approved Event:</span>{' '}
                  {conflict.purpose || 'Approved Reservation'}
                </p>
                <p>
                  <span className="font-semibold text-gray-900">Schedule:</span>{' '}
                  {conflict.facilityName} · {conflict.dateLabel} ({conflict.existingStart} – {conflict.existingEnd})
                </p>
              </div>
              <label className="flex items-start gap-2.5 text-xs text-gray-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vipOverrideConflict}
                  onChange={(e) => setVipOverrideConflict(e.target.checked)}
                  className="mt-0.5 rounded border-rose-300 text-[#C41E3A]"
                />
                <span>
                  <span className="font-semibold text-[#C41E3A]">
                    Override &amp; Displace Conflicting Approved Event
                  </span>{' '}
                  — Cancels the conflicting reservation, releases its venue and equipment, notifies the requester with suggested alternative venues/dates, and records this action in the Audit Log.
                </span>
              </label>
              {vipOverrideConflict && (
                <div className="space-y-1.5">
                  <Label htmlFor="vipOverrideReason" className="text-xs font-semibold text-gray-800">
                    Override Justification / Directive Reason <span className="text-red-600">*</span>
                  </Label>
                  <textarea
                    id="vipOverrideReason"
                    rows={2}
                    value={vipOverrideReason}
                    onChange={(e) => setVipOverrideReason(e.target.value)}
                    placeholder="Provide the official reason why this approved booking must be displaced for the VIP event (min. 10 characters)..."
                    className="w-full rounded-md border border-rose-300 bg-white px-3 py-2 text-xs text-gray-900 shadow-2xs focus:outline-none focus:ring-1 focus:ring-[#C41E3A]"
                  />
                </div>
              )}
            </div>
          )}

          {/* Smart Suggestions (Available Alternatives) */}
          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-lg space-y-4">
            <div className="flex items-center gap-2 text-amber-900">
              <Sparkles className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <h4 className="font-semibold text-sm">Smart Suggestions (Available Alternatives)</h4>
            </div>

            {loadingSuggestions ? (
              <p className="text-xs text-amber-800">Finding available venues and open dates…</p>
            ) : suggestions.venues.length === 0 && suggestions.dates.length === 0 ? (
              <p className="text-xs text-amber-800">
                No alternative venues or open dates were found within the next 3 weeks.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Alternative Venues */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#C41E3A]" />
                    Alternative Venues (Same Date &amp; Time)
                  </p>
                  {suggestions.venues.length === 0 ? (
                    <p className="text-xs text-gray-500 italic">No alternative venues available for this slot.</p>
                  ) : (
                    <div className="space-y-2">
                      {suggestions.venues.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between gap-2 p-2.5 bg-white border border-amber-200/80 rounded-md text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 truncate">{v.name}</p>
                            <p className="text-gray-500">
                              Capacity: {v.capacity.toLocaleString()} pax
                              {v.type ? ` · ${v.type}` : ''}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleSwitchVenue(v)}
                            className="h-7 px-2.5 text-xs border-[#C41E3A]/40 text-[#C41E3A] hover:bg-rose-50 flex-shrink-0"
                          >
                            Switch to Venue
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Nearest Open Dates */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                    <CalendarIcon className="w-3.5 h-3.5 text-[#C41E3A]" />
                    Nearest Open Dates (Same Venue)
                  </p>
                  {suggestions.dates.length === 0 ? (
                    <p className="text-xs text-gray-500 italic">No open dates found within 21 days.</p>
                  ) : (
                    <div className="space-y-2">
                      {suggestions.dates.map((d, idx) => (
                        <div
                          key={`${d.shiftDays}-${idx}`}
                          className="flex items-center justify-between gap-2 p-2.5 bg-white border border-amber-200/80 rounded-md text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 truncate">{d.label}</p>
                            <p className="text-gray-500">
                              {d.shiftDays > 0 ? `+${d.shiftDays}` : d.shiftDays} day(s) from selected
                            </p>
                          </div>
                          {onApplySuggestedDates && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => onApplySuggestedDates(d.dates)}
                              className="h-7 px-2.5 text-xs border-[#C41E3A]/40 text-[#C41E3A] hover:bg-rose-50 flex-shrink-0"
                            >
                              Use These Dates
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <hr className="my-4 border-gray-200" />

      {/* Expected Number */}
      <div className="space-y-2">
        <Label htmlFor="expectedNumber">
          Expected Number of Participants <span className="text-red-600">*</span>
        </Label>
        <Input
          id="expectedNumber"
          type="number"
          min="0"
          max={maxPax}
          value={expectedNumber}
          onChange={e => {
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
        <MaxPaxWarning venueName={venueNameForWarning} maxPax={maxPax} expected={expectedNumber} />
      </div>
    </div>
  );
}
