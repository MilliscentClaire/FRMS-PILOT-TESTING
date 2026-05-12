# Software Requirements Specification
## Module: Resource Allocation and Payment Management
### F.R.E.A.S. — Facility Reservation and Event Approval System
### University of Nueva Caceres (UNC)

**Document Version:** 1.0  
**Prepared By:** Milliscent Claire (Resource Allocation & Payment Management Module)  
**System:** F.R.E.A.S. Prototype 1 — React/TypeScript + Node.js + PostgreSQL (Prisma ORM)  
**Date:** May 2026

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional and non-functional requirements for the **Resource Allocation and Payment Management Module** of F.R.E.A.S. It serves as the authoritative reference for design, development, testing, and academic review of this module.

### 1.2 Scope
This module governs four core capabilities of F.R.E.A.S.:
1. Smart equipment requesting and validation (client-side)
2. Equipment review, preparation, and inventory management (staff-side)
3. Payment management and manual payment verification
4. Automated notification and alert delivery

It operates in conjunction with the Facility Management, Reservation & Scheduling, and Approval & Workflow modules developed by other team members.

### 1.3 System Overview
F.R.E.A.S. is a web-based reservation management platform for UNC that digitizes facility bookings and associated resource allocation. The system serves five primary user roles: **Student**, **Faculty**, **Staff** (subtypes: venue coordinator, accountant, janitorial, security, electrician, operator, ICT technician, sound operator, generator operator), **Admin** (subtypes: GBMO, VP for Administration), and **Guest** (external clients). Equipment data is persisted in a PostgreSQL database via Prisma ORM. The backend is deployed on Vercel as serverless functions. The frontend is built with React + TypeScript + Vite.

### 1.4 Definitions and Acronyms
| Term | Definition |
|------|-----------|
| GBMO | General Building Maintenance Office — the office responsible for facility and equipment management at UNC |
| OR Number | Official Receipt Number — a unique identifier printed on a physical receipt issued by the UNC cashier |
| Reservation | A confirmed booking of a facility linked to a user, a time window, equipment requests, and a payment record |
| EquipmentRequest | A sub-record (child model) of a Reservation listing a specific equipment item and its requested quantity |
| AuditLog | An immutable log record capturing every state change to payment or equipment data with timestamp and actor |
| Payment Deadline | A system-calculated cutoff (48 or 72 hours post-approval) by which the external client must upload payment evidence |
| Stock | The `available` field in the `Equipment` model — the count of units not currently reserved for any approved event |

### 1.5 References
- F.R.E.A.S. Prisma Schema (`prisma/schema.prisma`) — canonical database model
- `api/equipment.ts` — Equipment CRUD serverless handler
- `api/payments.ts` — Payment management serverless handler
- `api/notifications.ts` — Notification delivery serverless handler
- `components/EquipmentManagement.tsx` — Admin/staff inventory UI
- `components/EquipmentDashboard.tsx` — Staff daily equipment dashboard
- `components/PaymentManagement.tsx` — GBMO payment verification UI
- `components/PaymentRecording.tsx` — Accountant payment recording UI
- `components/RequestForm.tsx` — Client-side equipment request form

---

## 2. Overall Description

### 2.1 Product Perspective
This module is a sub-system of F.R.E.A.S. and depends on the Reservation model (owned by the Facility Management module) as its anchor entity. Every equipment request is a child record (`EquipmentRequest`) of a parent `Reservation`. Every payment record is a child record (`Payment`) of a parent `Reservation`. This cascade relationship means the lifecycle of equipment requests and payments is strictly tied to the lifecycle of their parent reservation.

### 2.2 User Classes and Characteristics

| User Class | Role in this Module | System Role/Subtype |
|---|---|---|
| Student / Faculty | Submits equipment requests as part of a facility reservation form | `role: 'student'` / `role: 'faculty'` |
| Guest (External Client) | Submits equipment requests; uploads payment evidence at the cashier portal | `role: 'guest'` |
| GBMO Admin | Final-stage approver; manages full inventory; verifies payments | `role: 'admin', subtype: 'gbmo'` |
| Technical Staff | Edits availability and condition of technical equipment only; cannot add or delete items | `role: 'staff', subtype: 'technical'` |
| Accountant Staff | Records payment transactions; marks payment status; triggers reservation confirmation | `role: 'staff', subtype: 'accountant'` |
| Venue Coordinator | Views daily equipment release forms for their assigned venue | `role: 'staff', subtype: 'venue_coordinator'` |

### 2.3 Operating Environment
- **Frontend:** React 18 + TypeScript, served via Vite dev server or Vercel CDN
- **Backend:** Node.js serverless functions on Vercel (`/api/*.ts`)
- **Database:** PostgreSQL hosted on Neon, accessed via Prisma ORM
- **Authentication:** JWT tokens, verified on every API call via `lib/auth.ts` (`verifyToken`)
- **File Storage:** Receipt image upload via URL/path stored in `Payment.receiptPhotoUrl`
- **Notifications:** In-app notification system via the `Notification` model; email alerts triggered server-side

### 2.4 Assumptions and Dependencies
- A valid `Reservation` record must exist before any `EquipmentRequest` or `Payment` record can be created.
- The facility reservation approval workflow (Stages 1–3) is completed by the Workflow module before payment steps are triggered.
- Equipment `rentalFee` values are pre-configured in the database by GBMO Admin; clients cannot alter prices.
- The physical cashier payment is always manual (cash); the system only captures the OR number and receipt image as evidence.

---

## 3. Key Feature 1: Smart Equipment Requesting and Validation (Client Side)

### 3.1 Feature Description
This feature enables authenticated users (students, faculty, and external guests) to select equipment items for their event directly within the reservation submission form (`RequestForm.tsx`). The system enforces real-time availability checks tied to the specific event date and time, preventing double-booking and over-requesting of equipment.

### 3.2 Functional Requirements

#### FR-1.1 Equipment Catalog Display
**Requirement:** The system shall display an **Equipment Catalog** categorized by type, showing each item's name, category label, and real-time available stock count.

**System Behavior:**
- Categories supported: `Audio-Visual`, `Furniture`, `Sports`, `Technical`, `Other` (mapped from database values `audio_visual`, `furniture`, `sports`, `technical`, `other`).
- The catalog is populated by calling `GET /api/equipment`, which retrieves all equipment records ordered alphabetically.
- Each catalog entry displays: Equipment Name, Category Badge, Total Quantity, Available Quantity, and Condition Badge (Good / Fair / Needs Repair / Out of Service).
- Items with `available = 0` are rendered with a red indicator and their "Add to Request" button is disabled (see FR-1.3).

**Data Source:** `Equipment` model — fields `name`, `category`, `quantity`, `available`, `condition`.

**Acceptance Criteria:**
- The catalog loads within 3 seconds of the form being opened.
- Categories are displayed as filterable tab buttons; clicking a category tab shows only items in that category.
- Stock counts reflect the current `available` value at the time of page load.

---

#### FR-1.2 Real-Time Inventory Check (Time-Slot Cross-Reference)
**Requirement:** The system shall perform a **Real-Time Inventory Check** that cross-references the user's selected event date and time against all other approved reservations to determine the true available stock for that specific time slot.

**System Behavior:**
- When a user selects an event date and time in the reservation form, the system queries for all `EquipmentRequest` records belonging to `Reservation` records that:
  - Have `status` of `approved` or `confirmed`
  - Have a `timeStart`–`timeEnd` window that overlaps with the user's requested window
- The system calculates effective availability per item:
  `effectiveAvailable = equipment.available - SUM(overlapping approved EquipmentRequests.quantityRequested)`
- This effective availability is used to drive FR-1.3 (button disabling) and FR-1.5 (dynamic warning).

**Acceptance Criteria:**
- If zero units are effectively available for the selected time slot, the "Add to Request" button for that item is disabled.
- The check is re-triggered whenever the user changes their event date or time in the form.

---

#### FR-1.3 Out-of-Stock Button Disabling
**Requirement:** The system shall disable the **"Add to Request"** button for any equipment item that has a current available stock of zero for the requested time slot.

**System Behavior:**
- The button state is bound to the computed `effectiveAvailable` for the item (see FR-1.2).
- When `effectiveAvailable === 0`, the button renders in a disabled/greyed state and is not clickable.
- An "Out of Stock" label or indicator is shown alongside the disabled button.

**Acceptance Criteria:**
- Disabled button cannot be activated via keyboard or assistive technology.
- The visual state clearly distinguishes "Out of Stock" items from available items.

---

#### FR-1.4 Multiple Equipment Selection with Quantity Input
**Requirement:** The system shall allow users to select multiple equipment types and enter a specific quantity for each, with the input field restricted to positive integers only.

**System Behavior:**
- The quantity input field uses `type="number"` with `min="1"` and `step="1"`.
- The system rejects decimal inputs (e.g., `2.5`) and negative numbers by enforcing `parseInt()` parsing server-side and HTML5 `min`/`step` constraints client-side.
- Users may add multiple distinct equipment types to a single equipment list. Each added item creates a line entry in the request list.

**Data Mapping:** Each selected item maps to one `EquipmentRequest` record with fields: `reservationId`, `equipmentId`, `quantityRequested`, `specialInstructions`.

**Acceptance Criteria:**
- Entering `0`, a negative number, or a decimal in the quantity field triggers a validation error and blocks form submission.
- The form allows adding at least 10 distinct equipment types in a single reservation.

---

#### FR-1.5 Dynamic Quantity Warning
**Requirement:** The system shall prevent a user from entering a quantity that exceeds the current available stock, displaying a **Dynamic Warning** message in real time.

**System Behavior:**
- As the user types in the quantity field, the input value is compared against `effectiveAvailable` for that item.
- If `requestedQuantity > effectiveAvailable`, the system displays an inline warning such as:  
  *"Only [N] [item name] available for your selected dates; you requested [X]."*
- The "Save Request" button is disabled while any quantity exceeds the available stock.

**Acceptance Criteria:**
- Warning appears immediately upon input change (no page reload required).
- Warning message includes the item name, available count, and requested count.
- The form cannot be submitted while any warning is active.

---

#### FR-1.6 Equipment List Management and Special Instructions
**Requirement:** The system shall allow users to **Update** or **Remove** items from their equipment list at any time before submission, and provide a **Special Instructions** text box for specific setup needs.

**System Behavior:**
- Each line item in the equipment list has an "Edit Quantity" button and a "Remove" button.
- Clicking "Remove" deletes that line item from the local state (not yet persisted until "Save Request" is clicked).
- The "Special Instructions" text area (mapped to `EquipmentRequest.specialInstructions`) accepts free-form text, e.g., *"Place 50 chairs in a semi-circle."*
- There is one Special Instructions field per equipment line item, allowing item-specific notes.

**Acceptance Criteria:**
- Removed items disappear from the list immediately without page refresh.
- Updated quantities re-trigger the dynamic availability check (FR-1.5).
- Special Instructions field accepts up to 500 characters.

---

#### FR-1.7 Save Equipment Request
**Requirement:** The system shall automatically save the equipment list as a sub-component of the main reservation form when the user clicks **"Save Request."**

**System Behavior:**
- "Save Request" triggers a `POST /api/bookings` call (or equivalent) that persists the parent `Reservation` record and, in the same transaction, creates all `EquipmentRequest` child records.
- Each `EquipmentRequest` is created with `status: 'pending'` and linked to the new `Reservation.id`.
- On successful save, the system displays a success toast notification and the equipment list becomes read-only until the user clicks "Edit."

**Data Mapping:**
```
EquipmentRequest {
  reservationId  → parent Reservation.id
  equipmentId    → Equipment.id (selected item)
  quantityRequested → user-entered quantity
  specialInstructions → user-entered notes
  status         → 'pending' (default)
}
```

**Acceptance Criteria:**
- All equipment line items are saved atomically with the parent reservation.
- If the parent reservation save fails, no orphaned `EquipmentRequest` records are created.
- The saved list is visible in the "My Requests" tracking view.

---

## 4. Key Feature 2: Equipment Review, Preparation, and Inventory (Staff Side)

### 4.1 Feature Description
This feature provides GBMO staff and technical staff with tools to review approved equipment requests, manage physical inventory counts, update item conditions, prepare equipment for release, and track return status. It is implemented primarily in `EquipmentManagement.tsx` and `EquipmentDashboard.tsx`.

### 4.2 Functional Requirements

#### FR-2.1 Daily Equipment Dashboard and Release Form
**Requirement:** The system shall generate a **Daily Equipment Dashboard** and a **Release Form** showing all approved requests grouped by building and room number, sorted by event start time.

**System Behavior:**
- The dashboard (`EquipmentDashboard.tsx`) queries all `EquipmentRequest` records whose parent `Reservation` has `status: 'approved'` or `status: 'confirmed'` and whose `timeStart` falls on the current calendar date.
- Requests are grouped by `Reservation.facility.name` (venue/building) and sorted ascending by `Reservation.timeStart`.
- Each group entry displays: Event Name/Purpose, Client Name, Facility, Time Slot, Equipment Items (name + quantity requested), and current status badge.
- The "Release Form" is a printable or downloadable view listing the same information, formatted for physical sign-off by warehouse staff.

**Acceptance Criteria:**
- The dashboard updates to reflect the current day's events automatically on load.
- At least the following columns are visible: Event, Client, Venue, Time, Equipment, Status.
- Printable Release Form can be triggered from the dashboard UI.

---

#### FR-2.2 Status Filter for Equipment Requests
**Requirement:** The system shall allow staff to filter equipment requests by **Status**: `Pending`, `Prepared`, `Issued`, `Returned`.

**System Behavior:**
- A filter control (tab buttons or dropdown) on the dashboard allows selecting one of the four status values.
- Selecting a status filters the displayed list to show only `EquipmentRequest` records with `status` matching the selection.
- Status values and their meanings:
  | Status | Meaning |
  |--------|---------|
  | `pending` | Request submitted; not yet prepared by warehouse |
  | `prepared` | Staff has physically gathered the equipment |
  | `issued` | Equipment handed over to the client/organizer |
  | `returned_good` | Equipment returned in good condition |
  | `returned_damaged` | Equipment returned with damage |

**Acceptance Criteria:**
- Filter applies instantly without page reload.
- An "All" option displays all statuses combined.
- Status badges use distinct colors: pending (gray), prepared (blue), issued (green), returned_good (teal), returned_damaged (red).

---

#### FR-2.3 Stock Adjustment Tool
**Requirement:** The system shall provide a **Stock Adjustment** tool for staff to manually adjust the total inventory count when new equipment is purchased, or to mark items as **"Damaged/Under Maintenance,"** which automatically reduces the pool of items available for reservation.

**System Behavior:**
- The GBMO Admin (and Technical Staff for their category) can click the "Edit" button on any equipment row to open an inline edit panel.
- Editable fields: `quantity` (total units owned), `available` (units available for booking), `condition` (Good / Fair / Needs Repair / Out of Service), `location`.
- When `condition` is set to `needs_repair` or `out_of_service`, the staff must also reduce `available` accordingly to prevent those units from being reserved.
- Changes are persisted via `PATCH /api/equipment` with fields `{ id, quantity, available, condition, location, notes }`.
- Every stock adjustment is logged in `AuditLog` with: `action: 'EQUIPMENT_STOCK_UPDATED'`, `entityType: 'Equipment'`, `entityId`, `oldValue` (JSON snapshot), `newValue` (JSON snapshot), `performedBy` (logged-in user's email), `createdAt` (timestamp).

**Role-Based Access:**
- `admin (gbmo)`: Can add new equipment, edit all fields, and delete equipment records.
- `staff (technical)`: Can edit `quantity`, `available`, `condition`, and `location` for **technical category** items only. Cannot add or delete.

**Acceptance Criteria:**
- Saving an edit updates the inventory table in real time without full page reload.
- An audit log entry is created for every successful PATCH operation.
- Setting `condition: 'out_of_service'` and `available: 0` immediately makes the item appear as "Out of Stock" in the client-side catalog.

---

#### FR-2.4 Staff Note for Unavailable Items
**Requirement:** The system shall allow staff to attach a **digital note** to a request if a specific item is unavailable, which will trigger a notification to the client.

**System Behavior:**
- On any `EquipmentRequest` row, an authorized staff member can click "Add Note" to open a text input.
- The note text is saved to `EquipmentRequest.staffNote`.
- Upon saving the note, the system automatically creates a `Notification` record for the requesting user with:
  - `type: 'equipment'`
  - `title: 'Equipment Update'`
  - `message: '[Item Name] in your reservation [ID] is currently unavailable. Staff note: [note text].'`
- The notification is visible in the client's **Notification Center** (`NotificationCenter.tsx`).

**Acceptance Criteria:**
- Staff note is saved and visible on the dashboard.
- A notification is delivered to the client within the same request-response cycle.
- The client receives the notification in their notification center without needing to refresh.

---

#### FR-2.5 Return Status Tracking
**Requirement:** The system shall track **Return Status**, allowing staff to mark equipment as **"Returned – Good Condition"** or **"Returned – Damaged"** after an event.

**System Behavior:**
- After an event's end time has passed, staff can update an `EquipmentRequest` record's `status` to `returned_good` or `returned_damaged`.
- Setting status to `returned_good`: the system increments `Equipment.available` by `quantityRequested`, restoring stock for future bookings.
- Setting status to `returned_damaged`: the system increments `Equipment.available` by a staff-specified quantity (which may be less than `quantityRequested`), and the remaining difference is flagged as damaged; `Equipment.condition` may be updated accordingly.
- The `EquipmentRequest.returnedAt` timestamp is set to `now()` when return status is recorded.

**Acceptance Criteria:**
- Marking "Returned – Good Condition" correctly restores the full requested quantity to `Equipment.available`.
- Marking "Returned – Damaged" allows staff to specify how many units were damaged; the non-damaged units are restored to stock.
- The `returnedAt` timestamp is recorded and visible in the audit trail.

---

#### FR-2.6 Staff Audit Trail for Equipment Actions
**Requirement:** The system shall log the **name of the staff member** who prepares equipment or updates inventory to maintain a clear audit trail.

**System Behavior:**
- When a staff member changes an `EquipmentRequest.status` to `prepared`, the system records their user email in `EquipmentRequest.preparedBy`.
- Every inventory update (`PATCH /api/equipment`) creates an `AuditLog` entry capturing `performedBy` (the staff member's email) and the full before/after state.
- Audit logs are queryable by `entityType`, `entityId`, `performedBy`, and `createdAt` range.

**Data Mapping:**
```
AuditLog {
  action      → 'EQUIPMENT_PREPARED' | 'EQUIPMENT_STOCK_UPDATED' | 'EQUIPMENT_RETURNED_DAMAGED'
  entityType  → 'EquipmentRequest' | 'Equipment'
  entityId    → record UUID
  oldValue    → JSON.stringify(before state)
  newValue    → JSON.stringify(after state)
  performedBy → tokenUser.email (from JWT)
  createdAt   → auto timestamp
  userId      → tokenUser.id
}
```

**Acceptance Criteria:**
- Every equipment status change creates a corresponding `AuditLog` record.
- The audit log entry includes the staff member's email, the timestamp, and the before/after values.
- Audit logs are retained for a minimum of three academic years (see NFR-6).
