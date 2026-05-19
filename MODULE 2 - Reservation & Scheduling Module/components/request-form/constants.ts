// ── Venue Definitions ────────────────────────────────────────────────────────
export const VENUE_MAX_PAX: Record<string, number> = {
  'Sports Palace':    1500,
  'Covered Court A':  600,
  'Covered Court B':  600,
  'Student Pavilion': 400,
  'Chapel':           300,
  'Social Hall':      200,
  'AVR / E-Library':  80,
  'AVR-EA':           60,
  'Dance Studio':     50,
};

export const COVERED_COURTS = ['Covered Court A', 'Covered Court B'];

export const UNIVERSITY_BUILDINGS = [
  'Main Building',
  'Engineering Building',
  'Arts & Sciences Building',
  'Business Building',
  'Nursing Building',
  'Law Building',
  'Graduate School Building',
  'College of Education Building',
  'Library',
  'Administration Building',
];

export const venueCategories = [
  { value: 'sports',    label: 'Sports Facilities',  venues: ['Sports Palace', 'Student Pavilion'], singleSelect: true },
  { value: 'court',     label: 'Covered Courts',      venues: ['Covered Court A', 'Covered Court B'], singleSelect: false },
  { value: 'events',    label: 'Event Spaces',        venues: ['Chapel', 'Social Hall'], singleSelect: true },
  { value: 'academic',  label: 'Academic Spaces',     venues: ['AVR / E-Library', 'AVR-EA', 'Dance Studio'], singleSelect: true },
  { value: 'classroom', label: 'Classroom',           venues: [], singleSelect: false },
  { value: 'lobby',     label: 'Lobby',               venues: UNIVERSITY_BUILDINGS, singleSelect: true },
  { value: 'grounds',   label: 'Grounds/Outdoor',     venues: UNIVERSITY_BUILDINGS, singleSelect: true },
];

// ── Activity Types ────────────────────────────────────────────────────────────
// Internal (UNC-FM-GB-25)
export const internalActivityTypes = [
  { value: 'university', label: 'University Sponsored' },
  { value: 'student',    label: 'Student Sponsored' },
];

// External / Guest (UNC-FM-GB-26)
export const guestActivityTypes = [
  { value: 'academic',           label: 'Academic' },
  { value: 'seminar_workshop',   label: 'Seminar / Workshop' },
  { value: 'sporting_event',     label: 'Sporting Event' },
  { value: 'university_sponsored', label: 'University Sponsored' },
  { value: 'training',           label: 'Training' },
  { value: 'others',             label: 'Others' },
];

// ── Section III: Resources Needed (Physical — from GBM Sheet UNC-FM-GB-25/26) ──
// These items now all have a `unit` so the quantity input appears when checked.
// Checking one means the student must specify how many they need.
export const physicalResources = [
  { id: 'philippineFlag',   label: 'Philippine Flag',    unit: 'pcs'   },
  { id: 'uncFlag',          label: 'UNC Flag',            unit: 'pcs'   },
  { id: 'aeratron',         label: 'Aeratron',            unit: 'units' },
  { id: 'rostrum',          label: 'Rostrum',             unit: 'pcs'   },
  { id: 'redCarpet',        label: 'Red Carpet',          unit: 'pcs'   },
  { id: 'standbyGenerator', label: 'Standby Generator',   unit: 'units' },
];

// Quantity-based items (checkbox + number input)
export const quantityResources = [
  { id: 'aircon',         label: 'Air Conditioner',  unit: 'units' },
  { id: 'airCooler',      label: 'Air Coolers',       unit: 'units' },
  { id: 'makoFan',        label: 'Mako Fan',          unit: 'units' },
  { id: 'displayBoards',  label: 'Display Boards',    unit: 'pcs'   },
  { id: 'pavilionTable',  label: 'Pavilion Table',    unit: 'pcs'   },
  { id: 'monoblocChairs', label: 'Monobloc Chairs',   unit: 'pcs'   },
  { id: 'longTable',      label: 'Long Table',        unit: 'pcs'   },
];

// ── Section IV: ICT Resources (from GBM Sheet UNC-FM-GB-25/26) ───────────────
// Single-count items
export const ictResources = [
  { id: 'soundSystem', label: 'Sound System' },
  { id: 'internet',    label: 'Internet / WiFi' },
  { id: 'projector',   label: 'Multi-Media Projector' },
  { id: 'ledWall',     label: 'LED Wall (to be approved by NSTP)' },
];

// Quantity-based items
export const ictQuantityResources = [
  { id: 'microphone',       label: 'Microphones',        unit: 'units' },
  { id: 'computer',         label: 'Computer(s)',         unit: 'units' },
  { id: 'printer',          label: 'Printer(s)',          unit: 'units' },
  { id: 'projectionScreen', label: 'Projection Screen',   unit: 'units' },
];

// ── V: Personnel Services (from GBM Sheet UNC-FM-GB-25/26) ──────────────────
export const personnelServices = [
  { label: 'Janitorial',             value: 'janitorial'         },
  { label: 'Security',               value: 'security'           },
  { label: 'ICT Technician',         value: 'ict_technician'     },
  { label: 'Electricians',           value: 'electrician'        },
  { label: 'Operators',              value: 'operator'           },
  { label: 'Sound System Operator',  value: 'sound_operator'     },
  { label: 'Generator Set Operator', value: 'generator_operator' },
];

// ── VII: Special Services (External form UNC-FM-GB-26 only) ─────────────────
export const specialServices = [
  { label: 'Glee Club',                              value: 'glee_club'         },
  { label: 'H/S Majorettes',                         value: 'hs_majorettes'     },
  { label: 'College Band',                           value: 'college_band'      },
  { label: 'CAT/ROTC Colors',                        value: 'cat_rotc_colors'   },
  { label: 'H/S DXMC',                               value: 'hs_dxmc'           },
  { label: 'College Majorettes',                     value: 'college_majorettes' },
  { label: 'Van (to be approved by VPAAS)',          value: 'van_vpaas'         },
];

// ── Classroom room numbers (Buildings × Rooms) ───────────────────────────────
export const CLASSROOM_BUILDINGS = UNIVERSITY_BUILDINGS;
export const CLASSROOM_ROOMS = Array.from({ length: 20 }, (_, i) => `${i + 101}`);
