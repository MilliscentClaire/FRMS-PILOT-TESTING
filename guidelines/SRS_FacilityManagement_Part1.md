# Software Requirements Specification
## Module: Facility Management
### F.R.E.A.S. — Facility Reservation and Event Approval System
### University of Nueva Caceres (UNC)

**Document Version:** 1.0  
**System:** F.R.E.A.S. Prototype 1 — React/TypeScript + Node.js + PostgreSQL (Prisma ORM)  
**Date:** May 2026

---

## 1. Introduction

### 1.1 Purpose
This SRS defines the functional and non-functional requirements for the **Facility Management Module** of F.R.E.A.S. It covers the administration, cataloging, availability control, and reporting of university venues managed by the General Building Maintenance Office (GBMO).

### 1.2 Scope
This module governs four core capabilities:
1. Facility catalog and profile management
2. Facility date blocking and availability control
3. System-wide user account management
4. Facility usage reporting and analytics

It provides the foundational data layer that the Reservation & Scheduling and Approval & Workflow modules depend on.

### 1.3 System Context
F.R.E.A.S. manages nine UNC venues across three categories:

| Facility | Type | Capacity |
|---|---|---|
| Sports Palace | Sports | 3,000 |
| Covered Court A | Sports | 500 |
| Covered Court B | Sports | 500 |
| Student Pavilion | Sports | 200 |
| Chapel | Events | 300 |
| Social Hall | Events | 250 |
| AVR / E-Library | Academic | 100 |
| AVR-EA | Academic | 80 |
| Dance Studio | Academic | 40 |

### 1.4 Definitions and Acronyms

| Term | Definition |
|------|-----------|
| GBMO | General Building Maintenance Office — primary facility administrator |
| Blocked Date | A date range during which a facility is marked unavailable for any new reservation |
| Facility Type | Classification of a venue: `sports`, `events`, or `academic` |
| isAvailable | Boolean field on the `Facility` model; `false` blocks the facility from being selectable in reservation forms |
| User Role | System-level access classification: `student`, `faculty`, `staff`, `admin`, `guest` |
| Subtype | Secondary role qualifier that further specifies a user's function within their role |
| KPI | Key Performance Indicator — a metric displayed on the analytics dashboard |

### 1.5 References
- `prisma/schema.prisma` — canonical database model (`Facility`, `BlockedDate`, `User`)
- `api/facilities.ts` — Facility CRUD serverless handler
- `api/blocked-dates.ts` — Blocked date management handler
- `api/users.ts` — User management serverless handler
- `components/FacilityBlocking.tsx` — Date blocking UI
- `components/UserManagement.tsx` — User administration UI
- `components/Reports.tsx` — Analytics and reporting UI
- `components/Dashboard.tsx` — Role-aware home dashboard

---

## 2. Overall Description

### 2.1 Module Responsibilities
The Facility Management Module is responsible for:
- Maintaining the authoritative list of reservable facilities and their attributes
- Enforcing availability rules that prevent reservations from being made on blocked dates
- Managing all user accounts across every role and subtype in the system
- Producing usage analytics and performance reports for administrators

### 2.2 User Classes

| User Class | Role in this Module | System Role/Subtype |
|---|---|---|
| GBMO Admin | Creates/deactivates facilities; blocks dates; full access to all reports | `role:'admin', subtype:'gbmo'` |
| VP Admin | Views reports; no facility or user modification rights | `role:'admin', subtype:'vp_administration'` |
| Venue Coordinator | Views facility list and their assigned venue's schedule | `role:'staff', subtype:'venue_coordinator'` |
| All Authenticated Users | View facility catalog to select a venue during reservation | All roles |
| GBMO Admin | Creates, edits, deactivates, and deletes user accounts | `role:'admin', subtype:'gbmo'` |

### 2.3 Operating Environment
- **Backend:** Node.js serverless functions on Vercel (`/api/facilities.ts`, `/api/blocked-dates.ts`, `/api/users.ts`)
- **Database:** PostgreSQL on Neon via Prisma ORM — models: `Facility`, `BlockedDate`, `User`
- **Frontend:** React 18 + TypeScript components: `FacilityBlocking.tsx`, `UserManagement.tsx`, `Reports.tsx`, `Dashboard.tsx`
- **Auth:** JWT tokens verified on every request via `verifyToken(req)`

---

## 3. Key Feature 1: Facility Catalog and Profile Management

### 3.1 Feature Description
This feature provides the system's master list of reservable facilities. It allows authorized administrators to register new venues, update facility attributes, toggle availability, and present the catalog to requesters during booking.

### 3.2 Functional Requirements

#### FR-FM-1.1 Facility Catalog Display
**Requirement:** The system shall display a complete **Facility Catalog** to all authenticated users, showing each venue's name, type, capacity, and availability status.

**System Behavior:**
- The catalog is populated by `GET /api/facilities`, which returns all `Facility` records ordered alphabetically by name.
- Each catalog entry displays: Facility Name, Type badge (`Sports` / `Events` / `Academic`), Maximum Capacity, and Availability status (`Available` / `Unavailable`).
- The catalog is consumed by `RequestForm.tsx` to populate the venue selection dropdown.
- Facilities with `isAvailable = false` are shown with a visual indicator (grayed out or "Unavailable" badge) and cannot be selected in the reservation form.

**Data Source:** `Facility` model — fields `id`, `name`, `type`, `capacity`, `isAvailable`.

**Acceptance Criteria:**
- All facilities load within 2 seconds of the page opening.
- Unavailable facilities appear in the list but are disabled/unselectable in the reservation form.
- The catalog displays the correct count of available facilities on the admin dashboard stat card.

---

#### FR-FM-1.2 Add New Facility
**Requirement:** The system shall allow GBMO Admin to **register a new facility** with a name, type, and capacity.

**System Behavior:**
- The admin accesses the facility registration form from the admin settings panel.
- Required fields: `name` (unique string), `type` (enum: `sports` / `events` / `academic`), `capacity` (positive integer).
- Submission triggers `POST /api/facilities` which validates input via `createFacilitySchema` (Zod) before creating the record.
- If the facility name already exists, the API returns HTTP 409 (Conflict) and displays: *"A facility with that name already exists."*
- New facilities default to `isAvailable: true`.

**Data Mapping:**
```
Facility {
  name       → unique string (e.g., "Main Auditorium")
  type       → 'sports' | 'events' | 'academic'
  capacity   → positive integer
  isAvailable → true (default)
}
```

**Acceptance Criteria:**
- Submitting without a name or type shows a validation error; the record is not created.
- A successfully added facility immediately appears in the catalog without page reload.
- Duplicate facility names are rejected at both the API level (HTTP 409) and the UI level (inline error message).

---

#### FR-FM-1.3 Edit Facility Profile
**Requirement:** The system shall allow GBMO Admin to **update** a facility's name, type, capacity, and availability status.

**System Behavior:**
- An "Edit" button on each facility row opens an inline edit panel with pre-filled current values.
- Editable fields: `name`, `type`, `capacity`, `isAvailable`.
- Changes are submitted via `PATCH /api/facilities` (if implemented) or via a direct Prisma `update` call with the facility's `id`.
- Setting `isAvailable = false` immediately prevents that facility from being selected in new reservation requests.
- Existing approved/confirmed reservations for the facility are NOT automatically cancelled when `isAvailable` is toggled to `false`; they remain intact.

**Acceptance Criteria:**
- Saving an edit updates the catalog display in real time.
- Setting `isAvailable = false` disables the facility in the reservation form dropdown immediately.
- The facility name uniqueness constraint is enforced on update (cannot rename to a name already in use).

---

#### FR-FM-1.4 Deactivate or Remove Facility
**Requirement:** The system shall allow GBMO Admin to **deactivate** a facility by setting `isAvailable = false`, or **permanently delete** a facility that has no associated reservations.

**System Behavior:**
- **Deactivation** (soft-disable): sets `Facility.isAvailable = false`. The facility remains in the database and its historical reservations are preserved.
- **Deletion** (hard delete): only permitted if the facility has zero associated `Reservation` records. If reservations exist, the API returns HTTP 409: *"Cannot delete facility with existing reservations. Please deactivate instead."*
- A confirmation dialog is shown before any deletion.

**Acceptance Criteria:**
- Deactivating a facility does not affect existing reservations.
- Attempting to hard-delete a facility with reservations is blocked with a clear error message.
- A deleted facility is immediately removed from the catalog.

---

## 4. Key Feature 2: Facility Date Blocking and Availability Control

### 4.1 Feature Description
This feature enables GBMO Admin to block specific date ranges for individual facilities, preventing any new reservations from being accepted during those periods. It is implemented in `FacilityBlocking.tsx` and `api/blocked-dates.ts`.

### 4.2 Functional Requirements

#### FR-FM-2.1 Create Date Block
**Requirement:** The system shall allow GBMO Admin to **block a date range** for a specific facility with a mandatory reason.

**System Behavior:**
- The admin selects a facility from a dropdown, picks a `Start Date` and `End Date` using date inputs, and enters a `Reason` (free text, e.g., *"Scheduled maintenance"*, *"Holiday closure"*).
- All four fields (facility, start date, end date, reason) are mandatory; submitting with any field empty shows a toast error: *"Please fill in all fields."*
- The system validates that `endDate >= startDate`; if not, it shows: *"End date must be after start date."*
- Submission triggers `POST /api/blocked-dates` which creates a `BlockedDate` record with fields: `facilityId`, `dateStart`, `dateEnd`, `reason`, `blockedBy` (logged-in admin's email).
- The `blockedBy` field is automatically populated from the JWT token (`tokenUser.email`).

**Data Mapping:**
```
BlockedDate {
  facilityId  → Facility.id
  dateStart   → Date (start of blocked range)
  dateEnd     → Date (end of blocked range)
  reason      → string (mandatory description)
  blockedBy   → admin's email (from JWT)
  createdAt   → auto timestamp
}
```

**Acceptance Criteria:**
- Submitting with any missing field is blocked and shows a descriptive error.
- A successfully created block immediately appears in the "Active Blocks" list.
- The blocked facility/date range is cross-referenced by the reservation form to prevent new bookings.

---

#### FR-FM-2.2 View Active and Expired Blocks
**Requirement:** The system shall display **Active Blocks** (current and future) separately from **Past Blocks** (expired) with relevant details for each.

**System Behavior:**
- The `FacilityBlocking.tsx` component fetches all `BlockedDate` records via `GET /api/blocked-dates` (which includes the linked `facility` name).
- **Active Blocks:** records where `dateEnd >= today`. Displayed with: Facility Name, "Blocked" badge, date range, reason, and the email of the admin who created the block.
- **Expired/Past Blocks:** records where `dateEnd < today`. Displayed in a collapsed section with reduced opacity; limited to the 10 most recent.
- Summary stat cards show counts of: Active Blocks, Expired Blocks, Total Facilities.

**Acceptance Criteria:**
- Active blocks are visually distinct from expired blocks.
- Each active block clearly shows the facility name, exact date range, and the responsible admin's email.
- The page accurately counts active blocks vs. expired blocks without page reload.

---

#### FR-FM-2.3 Remove Date Block
**Requirement:** The system shall allow GBMO Admin to **remove an active block**, immediately restoring availability for that facility and date range.

**System Behavior:**
- Each active block row has a "Remove" (trash icon) button.
- Clicking triggers a browser `confirm()` dialog: *"Remove this block?"*
- On confirmation, `DELETE /api/blocked-dates` is called with the `BlockedDate.id`.
- The block is hard-deleted from the database; the facility's date range becomes available for new reservations immediately.
- The active blocks list updates in real time after removal.

**Acceptance Criteria:**
- The confirmation dialog prevents accidental deletion.
- After removal, the unblocked date range is immediately available for new reservations.
- The block count on the summary cards decrements correctly.

---

#### FR-FM-2.4 Date Block Integration with Reservation Form
**Requirement:** The reservation form shall cross-reference all active `BlockedDate` records and **prevent users from submitting a reservation** for a facility on a blocked date.

**System Behavior:**
- When a user selects a facility and date/time in `RequestForm.tsx`, the system checks if any `BlockedDate` record exists where:
  - `BlockedDate.facilityId = selected facility`
  - `BlockedDate.dateStart <= requested date <= BlockedDate.dateEnd`
- If a block is found, the system displays an inline warning: *"[Facility Name] is not available from [Start Date] to [End Date]: [Reason]."*
- The "Submit Request" button remains disabled while the selected dates fall within a blocked range.
- Blocked date ranges are visually indicated on the calendar view (`CalendarView.tsx`) with a distinct color (e.g., red/hatched pattern).

**Acceptance Criteria:**
- Selecting a blocked date for an affected facility immediately triggers the warning without form submission.
- The "Submit Request" button cannot be activated while a blocked date conflict exists.
- Removing a block in `FacilityBlocking.tsx` immediately makes those dates selectable again in the reservation form (on next fetch).
