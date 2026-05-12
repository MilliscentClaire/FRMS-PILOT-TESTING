## 4. Key Feature 2: Reservation Tracking and Self-Service Management

### 4.1 Feature Description
This feature allows users to view their own reservation history, monitor the progress of each reservation through its approval workflow, edit pending reservations, and cancel reservations they no longer need. It is implemented in `RequestTracking.tsx`.

### 4.2 Functional Requirements

#### FR-RS-2.1 My Requests View
**Requirement:** The system shall display a **"My Requests"** list showing all reservations submitted by the logged-in user, with status badges and key details.

**System Behavior:**
- Fetches all reservations via `GET /api/bookings`, then filters client-side to show only those where `reservation.user.email === currentUser.email`.
- Each reservation entry displays:
  - Event Name (`purpose`)
  - Facility Name
  - Date and Time (`timeStart` / `timeEnd`)
  - Status badge: `Pending` (yellow), `Approved` (green), `Rejected` (red), `Confirmed` (blue), `Expired` (gray), `Cancelled` (gray)
  - Workflow stage progress indicator
- Reservations are sorted newest first (`createdAt` descending).
- A **"View Details"** button opens a modal showing the full reservation details including workflow stage history, submission timestamp, and any approver comments.

**Acceptance Criteria:**
- Only the logged-in user's own reservations are displayed; reservations from other users are not visible.
- Status badges use distinct colors for each status value.
- The list updates after any edit or cancellation without requiring a full page reload.

---

#### FR-RS-2.2 Workflow Progress Tracker
**Requirement:** The system shall display a **visual workflow progress tracker** for each reservation showing the current stage and the approval history.

**System Behavior:**
- For each reservation, `workflowStages` (ordered by `stageOrder`) are rendered as a progress bar or step list.
- Each stage shows: Stage Name, Role Type, Status (`waiting` / `pending` / `approved` / `rejected`), and `approvedAt` timestamp if approved.
- The currently active stage (`status: 'pending'`) is highlighted.
- Approved stages show a checkmark and the timestamp; rejected stages show an X with any comments.
- Stages still `waiting` (not yet reached) are grayed out.

**Acceptance Criteria:**
- The stage list accurately reflects the `workflowStages` array from the API response.
- An approved stage shows the approver's timestamp; a rejected stage shows the rejection reason/comment.
- The progress tracker updates when the user refreshes the tracking view.

---

#### FR-RS-2.3 Edit Pending Reservation
**Requirement:** The system shall allow users to **edit a reservation** while it is in `pending` status (before any approval action has been taken).

**System Behavior:**
- An "Edit" button is visible only for reservations with `status: 'pending'`.
- Clicking "Edit" opens a form pre-filled with the current reservation values.
- Editable fields: `purpose`, `timeStart`, `timeEnd`, `expectedAttendees`, `suspendClasses`, `personnelNeeded`.
- Changes are submitted via `PATCH /api/bookings` with `{ id, purpose?, timeStart?, timeEnd?, expectedAttendees?, suspendClasses?, personnelNeeded? }`.
- **Workflow Reset**: on any edit, the API resets **all** workflow stages to `status: 'waiting'` and then re-activates the first stage to `status: 'pending'`, effectively restarting the approval chain from Stage 1.
- A `Notification` is created for the submitting user: `type: 'pending'`, `title: 'Request Updated'`, `message: 'Your reservation has been updated and resubmitted for approval.'`

**Constraint:**
- Only reservations owned by the requesting user (`existing.userId === tokenUser.id`) can be edited.
- Reservations with `status !== 'pending'` return HTTP 400: *"Only pending reservations can be edited."*

**Acceptance Criteria:**
- The Edit button is hidden/disabled for reservations with any status other than `pending`.
- Saving an edit immediately triggers the workflow reset and creates a notification.
- The updated reservation appears in the tracking list with refreshed values.
- A different user attempting to edit another user's reservation via the API receives HTTP 403.

---

#### FR-RS-2.4 Cancel Pending Reservation
**Requirement:** The system shall allow users to **cancel their own pending reservation**, which permanently removes it from the system.

**System Behavior:**
- A "Cancel" button is shown only for reservations with `status: 'pending'`.
- A confirmation dialog is shown before proceeding: *"Are you sure you want to cancel this reservation? This action cannot be undone."*
- On confirmation, `DELETE /api/bookings` is called with `{ id }`.
- The API verifies ownership (`existing.userId === tokenUser.id`) and status (`status === 'pending'`).
- All associated `Notification` records for the reservation are deleted first (`prisma.notification.deleteMany({ where: { reservationId } })`).
- The `Reservation` record is then hard-deleted; cascade deletes remove all `WorkflowStage`, `ReservationPersonnel`, and `EquipmentRequest` child records automatically.
- All associated equipment quantities are restored to `Equipment.available` (see Resource Allocation Module NFR-2).

**Constraint:**
- Only `pending` reservations can be cancelled by the user; approved/confirmed reservations require admin intervention.
- A different user cannot cancel another user's reservation (HTTP 403).

**Acceptance Criteria:**
- Cancelled reservation disappears from the user's "My Requests" list immediately.
- Equipment quantities previously requested are restored to available stock.
- All notifications linked to the reservation are removed from all recipients.

---

#### FR-RS-2.5 Reservation Details Modal
**Requirement:** The system shall provide a **Reservation Details Modal** that shows the complete record of a reservation including all metadata, workflow history, and audit trail.

**System Behavior:**
- Accessible via the "View Details" button on any reservation row.
- The modal displays:
  - Reservation ID (UUID)
  - Event Name and Activity Type
  - Facility Name, Date, and Time
  - Expected Attendees and Class Suspension status
  - Requesting User Name, Email, and Department
  - Submission timestamp (`createdAt`) and last update timestamp (`updatedAt`)
  - Workflow stage history with stage names, roles, statuses, timestamps, and comments
  - Equipment requests (item names and quantities)
  - Personnel services requested
- The modal uses `ReservationDetailsModal.tsx` for consistent rendering.

**Acceptance Criteria:**
- The modal renders without errors for all reservation statuses.
- Workflow stage history shows all stages in order, including rejected stages.
- Timestamps display in the user's local timezone.

---

## 5. Key Feature 3: Scheduling Conflict Detection and Constraints

### 5.1 Feature Description
This feature ensures that no two reservations conflict for the same facility at the same time, that scheduling policies (lead time, examination bans) are enforced, and that the calendar accurately reflects the current state of all reservations.

### 5.2 Functional Requirements

#### FR-RS-3.1 Lead Time Enforcement
**Requirement:** The system shall enforce a mandatory **5-day lead time** by disabling all dates within 5 days of the current date in the date picker.

**System Behavior:**
- The `getLeadTimeDisabled(date: Date): boolean` function is passed as `isDateDisabled` to the calendar component.
- Calculation:
  ```
  today = current date (time set to 00:00:00)
  leadTimeDate = today + 5 days
  if date < leadTimeDate → disabled
  ```
- Disabled dates are rendered in a grayed-out, unclickable state in the UI.
- This is enforced entirely on the client side; the server does not currently re-validate lead time on `POST /api/bookings`.

**Acceptance Criteria:**
- Today's date and the next 4 days are not selectable in the calendar.
- The 6th day from today (5-day lead time satisfied) is selectable.
- Users cannot bypass this restriction by manually typing a date into the input.

---

#### FR-RS-3.2 Double-Booking Prevention
**Requirement:** The system shall prevent two users from booking the **same facility for overlapping time slots**.

**System Behavior:**
- The `POST /api/bookings` handler resolves `facilityName` to a `Facility.id` using exact-match then partial-match lookup.
- Before creating the reservation, the system checks for existing `Reservation` records where:
  - `facilityId = resolved facility`
  - `status` is `approved` or `confirmed`
  - Time windows overlap: `existingStart < newEnd AND existingEnd > newStart`
- If a conflict is found, the API returns HTTP 409: *"The selected facility is already booked for that time slot."*
- The calendar view (`CalendarView.tsx`) visually shows all existing approved/confirmed reservations as color-coded events, helping users self-serve availability checks before submitting.

**Acceptance Criteria:**
- Submitting a reservation for a facility/time slot that has an existing approved booking is rejected with HTTP 409.
- The calendar accurately shows booked slots to help users pick conflict-free times.
- Two `pending` reservations for the same slot are allowed (conflict is only enforced at the `approved`/`confirmed` level).

---

#### FR-RS-3.3 Blocked Date Integration
**Requirement:** The reservation form shall prevent users from selecting dates that have been blocked by the admin for a specific facility.

**System Behavior:**
- On Step 1 date selection and Step 2 venue selection, the system cross-references active `BlockedDate` records.
- If the selected date falls within `BlockedDate.dateStart` to `BlockedDate.dateEnd` for the chosen facility, an inline warning is displayed: *"[Facility] is unavailable from [Start] to [End]: [Reason]."*
- The "Next" button on Step 2 is disabled while a blocked date conflict is active.
- Server-side, `POST /api/bookings` also validates against `BlockedDate` records and returns HTTP 409 if a conflict is found.

**Acceptance Criteria:**
- A blocked facility/date combination cannot be submitted even if the client-side check is bypassed.
- The warning message includes the facility name, the full blocked date range, and the reason.
- After the admin removes a block, the dates are immediately available for new reservations.

---

#### FR-RS-3.4 Scheduling Guidelines Display
**Requirement:** The system shall display **General Guidelines** for facility reservation that users can review at any time during the form process.

**System Behavior:**
- A "Guidelines" button in the form header opens a modal (`Dialog`) with the full guidelines content, organized into four sections:
  1. **Submission & Scheduling Protocols**: 5-day lead time, availability check requirement, examination ban rule (10 days before major exams).
  2. **Eligibility & Accounts**: registered officers only, adviser approval requirement.
  3. **Event Details & Logistics**: layout requirements, external participants policy, fees.
  4. **Security & Conduct**: loitering policy for night/holiday events.
- The guidelines modal is accessible from both the main header button and the floating mini-stepper (visible when the user scrolls down).
- The guidelines are informational only; they do not enforce additional system-level validation beyond what is already implemented.

**Acceptance Criteria:**
- The guidelines modal opens from both the header button and the floating stepper.
- All four guideline sections are displayed in full without requiring additional API calls.
- The modal is scrollable for mobile users with a visible scrollbar.

---

## 6. Key Feature 4: Facility Reservation Calendar

### 6.1 Feature Description
The calendar view provides a visual representation of all scheduled facility reservations, enabling users and administrators to see what events are booked, on which dates, at which venues. It is implemented in `CalendarView.tsx`.

### 6.2 Functional Requirements

#### FR-RS-4.1 Calendar Display with Reservation Events
**Requirement:** The system shall display a **monthly calendar** showing all approved and confirmed reservations as color-coded events.

**System Behavior:**
- The calendar fetches all reservations via `GET /api/bookings` and renders approved/confirmed reservations as event markers on their `timeStart` date.
- Each event marker shows: Event Name (truncated), Facility Name, and Time.
- Events are color-coded based on user role, status, and time:
  - **Past Events** → Gray
  - **"You Are Needed" (Staff)** → Yellow (Highlights events where the logged-in staff member is assigned to provide personnel services)
  - **Approved** → Green
  - **Pending** (and other statuses) → Blue
- Blocked dates (from `BlockedDate` model) are rendered with a red or hatched background on affected facility dates.
- The calendar supports month navigation (previous/next month buttons).

**Acceptance Criteria:**
- The current month's events are shown on initial load.
- Navigating to a different month fetches/filters the correct events without losing all-event data.
- Clicking on a calendar event opens the `EventTooltip` component (`EventTooltip.tsx`) showing event details.

---

#### FR-RS-4.2 Facility Filter on Calendar
**Requirement:** The system shall allow users to **filter the calendar** to show events for a specific facility.

**System Behavior:**
- A facility filter dropdown lists all facilities from `GET /api/facilities`.
- Selecting a facility filters the calendar to show only events whose `facilityId` matches the selection.
- An "All Facilities" option (default) shows events for all venues simultaneously.

**Acceptance Criteria:**
- Selecting a facility shows only that facility's events on the calendar.
- Switching the filter does not require a page reload.
- The "All Facilities" option restores all events.

---

#### FR-RS-4.3 Event Tooltip and Detail View
**Requirement:** The system shall display an **Event Tooltip** when a user clicks on a calendar event, showing key details of the reservation.

**System Behavior:**
- Clicking an event marker on the calendar opens `EventTooltip.tsx` which displays:
  - Event Name / Purpose
  - Facility Name
  - Date, Start Time, and End Time
  - Activity Type badge
  - Number of expected attendees
  - Requesting user's name and department
  - Current status badge
- Admins and staff see an additional "View Full Details" button that opens the `ReservationDetailsModal`.
- Regular users (student/faculty/guest) can only see tooltips for their own events; other users' events show limited info (date, venue, time only — no personal details).

**Acceptance Criteria:**
- Clicking any visible event on the calendar opens the tooltip without navigating away from the calendar.
- The tooltip closes when the user clicks outside it or presses Escape.
- Admin users see full details for all events; regular users see full details only for their own events.

---

## 7. Key Feature 5: All-Bookings Admin View

### 7.1 Feature Description
This feature provides GBMO Admin and authorized staff with a system-wide view of all reservation records, with search, filter, and sort capabilities. It is implemented in `AllBookings.tsx`.

### 7.2 Functional Requirements

#### FR-RS-5.1 System-Wide Reservation List
**Requirement:** The system shall display **all reservations** across all users to authorized admin and staff users.

**System Behavior:**
- `GET /api/bookings` returns all `Reservation` records with their linked `user`, `facility`, and `workflowStages`.
- The list displays: Event Name, Requesting User, Department, Facility, Date/Time, Activity Type, and Status.
- Results are sorted by `createdAt` descending by default (newest first).

**Role-Based Access:**
- `admin (gbmo)`, `admin (vp_administration)`, and `staff (venue_coordinator)` can access the All Bookings view.
- Regular students, faculty, and guest users cannot access this view (navigation link is hidden; direct navigation returns to dashboard).

**Acceptance Criteria:**
- All reservations from all users appear in the list for admin users.
- The list is paginated or virtualized to handle large datasets without performance degradation.
- Non-admin users cannot see this view through any navigation path.

---

#### FR-RS-5.2 Search and Filter
**Requirement:** The system shall allow admin users to **search** reservations by event name, user name, or department, and **filter** by status or activity type.

**System Behavior:**
- A search text input filters results client-side against `purpose`, `user.name`, and `user.department`.
- Status filter dropdown: All / Pending / Approved / Rejected / Confirmed / Expired / Cancelled.
- Activity Type filter: All / Student / University / Guest.
- Filters combine (AND logic): a status filter of "Approved" and an activity type of "Student" shows only approved student reservations.

**Acceptance Criteria:**
- Search responds in real time (< 100ms) using client-side filtering.
- Clearing all filters restores the full list.
- Filter state persists within the session (does not reset on re-render).

---

#### FR-RS-5.3 Admin Reservation Cancellation
**Requirement:** The system shall allow GBMO Admin to **cancel any reservation** regardless of its current status, with a mandatory reason.

**System Behavior:**
- A "Cancel" button is available to GBMO Admin for any reservation in the All Bookings view.
- A confirmation dialog requires a reason text input before the cancellation proceeds.
- The admin cancellation updates `Reservation.status = 'cancelled'`.
- All associated equipment is returned to available stock.
- A `Notification` is created for the reservation owner: `type: 'rejection'`, `title: 'Reservation Cancelled by Admin'`, `message: 'Your reservation has been cancelled. Reason: [reason].'`

**Acceptance Criteria:**
- Admin can cancel reservations of any status (pending, approved, confirmed).
- Cancellation without entering a reason is blocked.
- The reservation owner receives a notification immediately upon admin cancellation.

---

## 8. Non-Functional Requirements

### NFR-RS-1: Performance
**Requirement:** The reservation form shall load and the calendar shall render within **3 seconds**. Form step transitions shall complete in under 500ms.

**Specification:**
- `GET /api/bookings` must respond in ≤ 2 seconds for up to 500 reservations.
- Step transitions (client-side state changes) complete in < 100ms; no API call is made between steps 1–4.
- Equipment inventory loads in ≤ 3 seconds (see Resource Allocation NFR-4).
- Calendar event rendering is client-side after initial data load; switching months uses already-fetched data.

**Acceptance Criteria:**
- The form is interactive within 3 seconds of page load.
- Step 1 to Step 2 transition completes in under 500ms.
- The calendar renders all current-month events within 3 seconds.

---

### NFR-RS-2: Data Integrity — Atomic Reservation Creation
**Requirement:** A reservation must be created atomically — either the `Reservation`, all `WorkflowStage` records, all `ReservationPersonnel` records, and all `EquipmentRequest` records are created together, or none are.

**Specification:**
- The `POST /api/bookings` handler uses Prisma's nested `create` within a single `reservation.create()` call:
  ```
  prisma.reservation.create({
    data: {
      ...,
      workflowStages: { create: stagesData },
      personnel: { create: personnelData },
      equipmentRequests: { create: equipmentData }
    }
  })
  ```
- If any part of the creation fails (e.g., invalid `equipmentId` FK), the entire transaction rolls back and no partial records are created.
- Equipment IDs are validated against the database before insertion: `prisma.equipment.findMany({ where: { id: { in: requestedIds } } })`.

**Acceptance Criteria:**
- A reservation with invalid equipment IDs fails completely — no `Reservation` record is created.
- A successful reservation always has at least one `WorkflowStage` record.
- No orphaned `WorkflowStage` or `EquipmentRequest` records exist without a parent `Reservation`.

---

### NFR-RS-3: Security — Ownership Enforcement
**Requirement:** Users may only edit or cancel their own reservations. Cross-user modification is blocked at the API level.

**Specification:**
- `PATCH /api/bookings`: verifies `existing.userId === tokenUser.id`; returns HTTP 403 if not.
- `DELETE /api/bookings`: verifies `existing.userId === tokenUser.id`; returns HTTP 403 if not.
- Admin cancellation uses a separate endpoint/path that checks `tokenUser.role === 'admin'` instead.

**Acceptance Criteria:**
- User A cannot edit or cancel User B's reservation through any API path.
- A student attempting to cancel a faculty member's reservation receives HTTP 403.

---

### NFR-RS-4: Usability — Progressive Form Disclosure
**Requirement:** The multi-step form shall use **progressive disclosure** — only the current step's fields are visible at any time, with clear visual progress indication.

**Specification:**
- `StepProgressBar` renders all 5 steps as a horizontal progress bar with clickable step labels.
- Users can navigate **backward** to any previously completed step by clicking its label in the progress bar.
- Users can navigate **forward** only one step at a time, only if the current step passes validation.
- A floating mini-stepper appears when the user scrolls past 250px, showing the current progress and a "Back to Top" button.

**Acceptance Criteria:**
- The step progress bar accurately reflects the current step and all completed steps.
- Clicking a previously completed step number navigates directly to that step without re-validation.
- The floating mini-stepper is visible only when the user has scrolled down.

---

### NFR-RS-5: Scheduling Policy Compliance
**Requirement:** The system shall enforce UNC scheduling policies automatically, without requiring manual intervention from administrators for routine restrictions.

**Specification:**
- **5-Day Lead Time:** Enforced client-side by `getLeadTimeDisabled()` on every date selection.
- **Blocked Dates:** Enforced both client-side (form warning) and server-side (API validation).
- **Double-Booking Prevention:** Enforced server-side on every `POST /api/bookings` for approved/confirmed reservations.
- **Workflow Auto-Routing:** `WorkflowEngine.tsx` determines the correct approval chain without admin manual assignment.

**Acceptance Criteria:**
- No reservation can be submitted for a date within 5 days of today.
- No reservation can be approved for a facility that has an existing approved/confirmed reservation in the same time slot.
- Every submitted reservation has a workflow chain appropriate to its activity type and department.

---

## 9. System Constraints

| Constraint | Detail |
|---|---|
| Lead Time | Minimum 5 days between submission date and event date (client-side enforced) |
| Edit Eligibility | Only `pending` reservations can be edited or cancelled by users |
| Cancellation Cascade | Hard-delete of reservation cascades to WorkflowStage, ReservationPersonnel, EquipmentRequest |
| Workflow Reset on Edit | Any edit resets all approval stages to `waiting` and restarts from Stage 1 |
| Facility Lookup | Facility is resolved by name-matching (exact then partial); facility must exist in DB |
| Equipment Validation | Equipment IDs are validated against DB before `EquipmentRequest` creation |
| Status Values | `pending`, `approved`, `rejected`, `confirmed`, `expired`, `cancelled`, `completed` |

---

## 10. Appendix A — Reservation Data Model

| Model | Key Fields | Purpose |
|---|---|---|
| `Reservation` | `id`, `purpose`, `activityType`, `status`, `expectedAttendees`, `suspendClasses`, `timeStart`, `timeEnd`, `userId`, `facilityId`, `createdAt`, `updatedAt` | Core reservation record |
| `WorkflowStage` | `id`, `stageOrder`, `stageName`, `roleType`, `status`, `comments`, `approvedAt`, `reservationId` | Approval chain steps |
| `ReservationPersonnel` | `id`, `reservationId`, `role` | Support staff assignments |
| `EquipmentRequest` | `id`, `reservationId`, `equipmentId`, `quantityRequested`, `specialInstructions`, `status` | Equipment line items |

---

## 11. Appendix B — API Endpoints (Reservation & Scheduling Module)

| Method | Endpoint | Description | Authorized Roles |
|---|---|---|---|
| `GET` | `/api/bookings` | Retrieve all reservations with relations | All authenticated users |
| `POST` | `/api/bookings` | Submit a new reservation | All authenticated users |
| `PATCH` | `/api/bookings` | Edit a pending reservation (owner only) | Reservation owner |
| `DELETE` | `/api/bookings` | Cancel a pending reservation (owner only) | Reservation owner |
| `GET` | `/api/facilities` | Facility list for venue selection | All authenticated users |
| `GET` | `/api/equipment` | Equipment inventory for Step 3 | All authenticated users |
| `GET` | `/api/blocked-dates` | Active blocked dates for conflict checking | All authenticated users |
