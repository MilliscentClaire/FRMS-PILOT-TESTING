import { z } from 'zod';

// Login Validation
export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
  role: z.string().optional(), // selected role from login form — enforced server-side
});

// Bookings / Reservations Validation
export const createBookingSchema = z.object({
  purpose: z.string().min(1, 'Purpose is required'),
  activityType: z.string().optional(),
  requestingOrg: z.string().optional(),
  expectedAttendees: z.union([z.number(), z.string()]).optional(),
  suspendClasses: z.boolean().optional(),
  timeStart: z.string(),
  timeEnd: z.string(),
  dates: z.string().optional(),
  dateTimes: z.string().optional(),
  userEmail: z.string().email('Invalid user email'),
  facilityName: z.string().min(1, 'Facility name is required'),
  workflowStages: z.array(z.any()).optional(),
  personnelNeeded: z.array(z.string()).optional(),
  equipmentRequests: z.any().optional(),
  adviserName: z.string().optional(),
  adviserEmail: z.string().optional(),
  layoutFileUrl: z.string().optional(),
  layoutDescription: z.string().optional(),
  agreedToGuidelines: z.boolean().optional(),
  isFundraising: z.boolean().optional(),
});

export const updateBookingStatusSchema = z.object({
  id: z.string().min(1, 'Booking ID is required'),
  status: z.enum(['pending', 'approved', 'rejected']),
});

// Approvals Validation
export const approveSchema = z.object({
  stageId: z.string().min(1, 'Stage ID is required'),
  action: z.enum(['approve', 'reject']),
  comments: z.string().optional(),
  userEmail: z.string().email('Invalid user email'),
});

// Facilities Validation
export const createFacilitySchema = z.object({
  name: z.string().min(1, 'Facility name is required'),
  type: z.string().min(1, 'Facility type is required'),
  capacity: z.number().int().min(0).optional().default(0),
  description: z.string().optional(),
  amenities: z.string().optional(),
  imageUrl: z.string().optional(),
});

export const updateFacilitySchema = z.object({
  id: z.string().min(1, 'Facility ID is required'),
  name: z.string().min(1).optional(),
  type: z.string().min(1).optional(),
  capacity: z.number().int().min(0).optional(),
  isAvailable: z.boolean().optional(),
  description: z.string().optional(),
  amenities: z.string().optional(),
  imageUrl: z.string().optional(),
});

// Equipment Validation
export const createEquipmentSchema = z.object({
  name: z.string().min(1, 'Equipment name is required'),
  category: z.string().min(1, 'Category is required'),
  quantity: z.number().int().min(0).optional(),
  available: z.number().int().min(0).optional(),
  condition: z.string().optional(),
  location: z.string().optional(),
  notes: z.string().optional(),
});

export const updateEquipmentSchema = z.object({
  id: z.string().min(1, 'Equipment ID is required'),
  name: z.string().optional(),
  category: z.string().optional(),
  quantity: z.number().int().min(0).optional(),
  available: z.number().int().min(0).optional(),
  condition: z.string().optional(),
  location: z.string().optional(),
  notes: z.string().optional(),
});

// Users Validation
export const createUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(1, 'Name is required'),
  role: z.enum(['student', 'faculty', 'staff', 'admin', 'guest']).optional(),
  subtype: z.string().optional(),
  department: z.string().optional(),
  idNumber: z.string().optional(),
  organization: z.string().optional(),
  organizations: z.string().nullable().optional(),
  phone: z.string().optional(),
});

export const updateUserSchema = z.object({
  id: z.string().min(1, 'User ID is required'),
  name: z.string().optional(),
  email: z.string().email('Invalid email').optional(),
  password: z.string().min(6).optional(),
  role: z.enum(['student', 'faculty', 'staff', 'admin', 'guest']).optional(),
  subtype: z.string().optional(),
  department: z.string().optional(),
  idNumber: z.string().optional(),
  organizations: z.string().nullable().optional(),
  isVerified: z.boolean().optional(),
});

// Payments Validation
export const createPaymentSchema = z.object({
  reservationId: z.string().min(1, 'Reservation ID is required'),
  amountDue: z.number().positive('Amount due must be positive'),
});

export const updatePaymentSchema = z.object({
  id: z.string().min(1, 'Payment ID is required'),
  amountPaid: z.number().min(0, 'Amount paid cannot be negative'),
  paymentMethod: z.string().min(1, 'Payment method is required'),
  receiptNumber: z.string().optional(),
});
