// ── Venue Definitions ────────────────────────────────────────────────────────
export const VENUE_MAX_PAX: Record<string, number> = {
  'Sports Palace':         1500,
  'Covered Court A':       300,
  'Covered Court B':       500,
  'Combined Covered Court': 1000,
  'Student Pavilion':      400,
  'Chapel':                300,
  'Social Hall':           150,
  'E-Library':             80,
  'Audio-Visual Room (AVR)': 80,
  'AVR-EA':                60,
  'Dance Studio':          50,
  'Computer Lab GH 20':    40,
  'Computer Lab GH 22':    40,
  'Computer Lab GH 23':    40,
  'Computer Lab GH 26':    40,
  'Computer Lab GH 27':    40,
  'Computer Lab GH 28':    40,
  'Computer Lab GH 32':    40,
  'Computer Lab GH 34':    40,
  'Computer Lab GH 35':    40,
  'Computer Lab AMS':      60,
  'Computer Lab AM':       40,
  'Grounds in front of CC': 500,
  'Grounds in front of Lolo Brown': 500,
  'Grounds in front of Library': 500,
};

export const COVERED_COURTS = ['Covered Court A', 'Covered Court B'];

export const UNIVERSITY_BUILDINGS: string[] = [];

export const venueCategories = [
  { value: 'sports',    label: 'Sports Facilities',  venues: [], singleSelect: true },
  { value: 'court',     label: 'Covered Courts',      venues: [], singleSelect: false },
  { value: 'events',    label: 'Event Spaces',        venues: [], singleSelect: true },
  { value: 'academic',  label: 'Academic Spaces',     venues: [], singleSelect: true },
  { value: 'classroom', label: 'Classroom',           venues: [], singleSelect: false },
  { value: 'lobby',     label: 'Lobby',               venues: [], singleSelect: false },
  { value: 'grounds',   label: 'Grounds/Outdoor',     venues: [], singleSelect: true },
];

// ── Activity Types ────────────────────────────────────────────────────────────
// Internal (UNC-FM-GB-25)
export const internalActivityTypes = [
  { value: 'university', label: 'University Sponsored' },
  { value: 'student',    label: 'Student Sponsored' },
  { value: 'others',     label: 'Others (Please specify)' },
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
  { id: 'philippineFlag',   label: 'Philippine Flag',             unit: 'pcs'   },
  { id: 'uncFlag',          label: 'UNC Flag',                    unit: 'pcs'   },
  { id: 'aeratron',         label: 'Aeratron',                    unit: 'units' },
  { id: 'rostrum',          label: 'Rostrum',                     unit: 'pcs'   },
  { id: 'redCarpet',        label: 'Red Carpet',                  unit: 'pcs'   },
  { id: 'standbyGenerator', label: 'Standby Generator',           unit: 'units' },
];

// Quantity-based items (checkbox + number input)
export const quantityResources = [
  { id: 'aircon',         label: 'Air Conditioner',               unit: 'units' },
  { id: 'airCooler',      label: 'Air Cooler',                    unit: 'units' },
  { id: 'makoFan',        label: 'Mako Fan',                      unit: 'units' },
  { id: 'displayBoards',  label: 'Display Boards',                unit: 'pcs'   },
  { id: 'displayPanel',   label: 'Display Panel [DP]',            unit: 'pcs'   },
  { id: 'pavilionTable',  label: 'Pavilion Table',                unit: 'pcs'   },
  { id: 'monoblocChairs', label: 'Monobloc Chairs',               unit: 'pcs'   },
  { id: 'longTable',      label: 'Long Table',                    unit: 'pcs'   },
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
  { id: 'microphone',       label: 'Microphone (Wireless)', unit: 'units' },
  { id: 'computer',         label: 'Computer',              unit: 'units' },
  { id: 'printer',          label: 'Printer',               unit: 'units' },
  { id: 'projectionScreen', label: 'Projection Screen',     unit: 'units' },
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

import type { ResourceLocationAllocationInput } from '../../lib/resourceAllocationUtils';

export interface CatalogResourceItem {
  id: string | number;
  name: string;
  category: string;
  quantity: number;
  usableQuantity?: number;
  available?: number;
  availableQuantity?: number;
  rentalFee?: number | null;
  managedBy?: string | null;
  condition?: string | null;
  location?: string | null;
  notes?: string | null;
  locationAllocations?: ResourceLocationAllocationInput[];
}

// ── Classroom room numbers (Buildings × Rooms) ───────────────────────────────
export const CLASSROOM_BUILDINGS = UNIVERSITY_BUILDINGS;
export const CLASSROOM_ROOMS = Array.from({ length: 20 }, (_, i) => `${i + 101}`);
