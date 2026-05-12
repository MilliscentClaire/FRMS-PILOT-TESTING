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

// ── Physical (non-ICT) Resources ─────────────────────────────────────────────
export const physicalResources = [
  { id: 'philippineFlag',    label: 'Philippine Flag' },
  { id: 'uncFlag',           label: 'UNC Flag' },
  { id: 'aeratron',          label: 'Aeratron' },
  { id: 'rostrum',           label: 'Rostrum' },
  { id: 'redCarpet',         label: 'Red Carpet' },
  { id: 'standbyGenerator',  label: 'Standby Generator' },
];

export const quantityResources = [
  { id: 'aircon',         label: 'Air Conditioner', unit: 'units' },
  { id: 'airCooler',      label: 'Air Cooler',       unit: 'units' },
  { id: 'moboFan',        label: 'Mobo Fan',          unit: 'units' },
  { id: 'displayBoards',  label: 'Display Boards',    unit: 'pcs'   },
  { id: 'pavilionTable',  label: 'Pavilion Tables',   unit: 'pcs'   },
  // NOTE: Monobloc/plastic chairs are in the GBMO equipment inventory below — not duplicated here
  { id: 'longTable',      label: 'Long Tables',       unit: 'pcs'   },
];

// ── ICT Resources ─────────────────────────────────────────────────────────────
export const ictResources = [
  { id: 'soundSystem', label: 'Sound System' },
  { id: 'internet',    label: 'Internet/WiFi' },
  { id: 'projector',   label: 'Multi-Media Projector' },
  { id: 'ledWall',     label: 'LED Wall (to be approved by NSTP)' },
];

export const ictQuantityResources = [
  { id: 'microphone',       label: 'Microphones',       unit: 'units' },
  { id: 'computer',         label: 'Computers',         unit: 'units' },
  { id: 'printer',          label: 'Printers',          unit: 'units' },
  { id: 'projectionScreen', label: 'Projection Screens', unit: 'units' },
];

// ── Personnel Services ────────────────────────────────────────────────────────
export const personnelServices = [
  { label: 'Janitorial',             value: 'janitorial'         },
  { label: 'Security',               value: 'security'           },
  { label: 'Electricians',           value: 'electrician'        },
  { label: 'Operators',              value: 'operator'           },
  { label: 'ICT Technician',         value: 'ict_technician'     },
  { label: 'Sound System Operator',  value: 'sound_operator'     },
  { label: 'Generator Set Operator', value: 'generator_operator' },
];

// ── Classroom room numbers (Buildings × Rooms) ───────────────────────────────
export const CLASSROOM_BUILDINGS = UNIVERSITY_BUILDINGS;
export const CLASSROOM_ROOMS = Array.from({ length: 20 }, (_, i) => `${i + 101}`);
