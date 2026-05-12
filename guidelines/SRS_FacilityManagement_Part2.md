## 5. Key Feature 3: System-Wide User Account Management

### 5.1 Feature Description
This feature provides GBMO Admin with a centralized interface to create, view, edit, and delete user accounts for all roles in the system. It is implemented in `UserManagement.tsx` and `api/users.ts`. The user directory serves as the authentication backbone of F.R.E.A.S., defining who can log in and what they can access.

### 5.2 Functional Requirements

#### FR-FM-3.1 User Directory Display
**Requirement:** The system shall display a **User Directory** to GBMO Admin showing all registered accounts grouped by role, with search and department filter capabilities.

**System Behavior:**
- `GET /api/users` retrieves all `User` records with a `_count` of their associated reservations.
- The directory is organized into five role categories: **Students**, **Faculty**, **Staff**, **Admins**, **Guests**.
- Each category is represented by a color-coded tile button showing the role label and total user count. Clicking a tile opens a **Category Modal** with a filtered list.
- Inside the Category Modal, users can search by name, email, or department, and filter by department using a dropdown.
- Each user row in the directory displays: Avatar (initials), Full Name, Role badge, Subtype label, Email, Department, and Reservation count badge.
- The "Recently Added Users" section on the main directory shows the 8 most recently created accounts sorted by `createdAt` descending.

**Role Color Coding:**
| Role | Color |
|------|-------|
| Admin | Purple |
| Faculty | Blue |
| Staff | Orange |
| Student | Green |
| Guest | Gray |

**Acceptance Criteria:**
- All users load within 3 seconds of navigating to the User Management page.
- Searching in the Category Modal filters results in real time without API calls.
- The user count on each category tile is accurate and updates after add/delete operations.

---

#### FR-FM-3.2 Add New User Account
**Requirement:** The system shall allow GBMO Admin to **create new user accounts** with all required profile fields, including role, subtype, department, and a securely hashed password.

**System Behavior:**
- An "Add User" button opens a dialog with fields:
  - **Full Name** (required)
  - **Email** (required, must be unique, format-validated)
  - **Role** (required, enum: `student` / `faculty` / `staff` / `admin` / `guest`)
  - **Subtype / Position** (conditional, shown only when the selected role has defined subtypes)
  - **Department** (optional free text)
  - **Student ID Number** (optional, shown only for `student` role)
  - **Password** (required for new accounts, minimum 6 characters)
- Submission triggers `POST /api/users` which hashes the password with `bcrypt` (10 salt rounds) before storing it as `passwordHash`.
- Email uniqueness is enforced; duplicate emails return HTTP 409: *"Email already exists."*
- The subtype dropdown is dynamically populated based on the selected role:

| Role | Available Subtypes |
|------|--------------------|
| `admin` | `gbmo`, `vp_administration` |
| `staff` | `venue_coordinator`, `technical`, `janitorial`, `security`, `electrician`, `sound_operator`, `generator_operator`, `ict_technician`, `accountant` |
| `faculty` | `regular`, `coordinator` (SAC), `dean` |
| `student` | `7-10th_grade`, `11-12th_grade`, `college` |
| `guest` | *(no subtype)* |

**Acceptance Criteria:**
- Submitting without Name, Email, Role, or Password is blocked with a field-specific validation error.
- Passwords are never stored in plaintext; `passwordHash` is the only stored credential.
- A newly created user can immediately log in with their assigned credentials.
- Duplicate email addresses are rejected before database insertion.

---

#### FR-FM-3.3 Edit User Account
**Requirement:** The system shall allow GBMO Admin to **update** any user account's profile fields, including optionally resetting their password.

**System Behavior:**
- The "Edit" (pencil icon) button on any user row opens the edit dialog pre-filled with the user's current values.
- All fields from FR-FM-3.2 are editable.
- The **Password** field is optional during edit: if left blank, the existing `passwordHash` is retained unchanged. If a new password is entered (minimum 6 characters), it is hashed and replaces the current one.
- Changes are submitted via `PATCH /api/users` with `{ id, name, email, role, subtype, department, idNumber, password? }`.
- Email uniqueness is enforced on update (cannot change to an email already used by another account).

**Acceptance Criteria:**
- Leaving the password field blank during edit does not change the user's existing password.
- Changing a user's `role` or `subtype` immediately affects their access level on their next login.
- Editing a user's department updates their department label across all reservation records associated with them.

---

#### FR-FM-3.4 Delete User Account
**Requirement:** The system shall allow GBMO Admin to **permanently delete** a user account, with a confirmation dialog to prevent accidental deletion.

**System Behavior:**
- The "Delete" (trash icon) button on any user row opens a confirmation dialog showing the user's name.
- Confirmation dialog text: *"Are you sure you want to remove [Name]? This will also delete all their notifications. This cannot be undone."*
- On confirmation, `DELETE /api/users` is called with `{ id }`.
- The system deletes the `User` record, which cascades to delete all associated `Notification` records.
- **Constraint:** If the user has existing `Reservation` records, the system should warn the admin; reservations are preserved (they are not cascaded-deleted) to maintain historical integrity.

**Acceptance Criteria:**
- Deletion without confirmation is impossible — the confirm dialog must be explicitly submitted.
- Deleted users are immediately removed from the user directory without page reload.
- Notifications linked to the deleted user are removed from the database.
- Reservations previously submitted by the deleted user remain intact in the system for audit purposes.

---

#### FR-FM-3.5 Role-Based Access Restriction for User Management
**Requirement:** Only **GBMO Admin** shall have access to the User Management page and its CRUD operations. All other roles shall be blocked at both the API and UI levels.

**System Behavior:**
- The `UserManagement` component is conditionally rendered only when `currentUser.role === 'admin'` in `Layout.tsx`.
- API endpoints `POST`, `PATCH`, and `DELETE` on `/api/users` verify the token and check that `tokenUser.role === 'admin'`; non-admin requests receive HTTP 403.
- The `GET /api/users` endpoint (user directory) is accessible to all authenticated users to allow cross-role lookups (e.g., assignment of approvers), but sensitive fields like `passwordHash` are never returned in API responses.

**Acceptance Criteria:**
- A `student`, `faculty`, `staff`, or `guest` user cannot access the User Management UI (the navigation option is hidden).
- A direct API call to `POST /api/users` from a non-admin JWT token returns HTTP 403.
- The `passwordHash` field is never included in any `GET /api/users` API response.

---

## 6. Key Feature 4: Facility Usage Reporting and Analytics

### 6.1 Feature Description
This feature provides GBMO Admin (and VP Admin) with a real-time analytics dashboard that summarizes facility reservation activity, approval performance, and departmental usage patterns. It is implemented in `Reports.tsx` and `Dashboard.tsx`.

### 6.2 Functional Requirements

#### FR-FM-4.1 Key Performance Indicator (KPI) Dashboard
**Requirement:** The system shall display a set of **Key Performance Indicators** on the Reports page showing aggregate reservation statistics.

**System Behavior:**
- The dashboard is populated by simultaneously fetching `GET /api/bookings` and `GET /api/facilities`.
- The following KPIs are computed client-side and displayed as stat cards:

| KPI | Calculation |
|-----|------------|
| **Total Reservations** | `COUNT(bookings)` — all time |
| **Approval Rate** | `(approved_count / total_count) × 100` — displayed as a percentage |
| **Pending Now** | `COUNT(bookings WHERE status = 'pending')` |
| **Avg. Approval Time** | Mean of `(lastApprovedStage.approvedAt − reservation.createdAt)` in days, across all approved reservations |

**Acceptance Criteria:**
- All four KPI cards are visible on page load.
- Approval Rate displays as a whole-number percentage (e.g., `75%`).
- Average Approval Time is rounded to one decimal place (e.g., `2.5 days`).
- If no approved reservations exist, Avg. Approval Time shows `—`.

---

#### FR-FM-4.2 Reservation Status Breakdown
**Requirement:** The system shall display a visual **Status Breakdown** showing the proportion of reservations in each status category.

**System Behavior:**
- A horizontal bar chart (implemented as CSS progress bars) shows three rows:
  - **Approved:** count and percentage of total
  - **Pending:** count and percentage of total
  - **Rejected:** count and percentage of total
- Bar widths are proportional to `(status_count / total_count) × 100%`.
- Color coding: Approved = green, Pending = yellow/amber, Rejected = red.

**Acceptance Criteria:**
- Bar widths are accurate to the nearest whole percentage.
- The three rows sum to 100% (or close, accounting for `confirmed`, `expired`, and `completed` statuses).
- When total is 0, all bars show 0% width without errors.

---

#### FR-FM-4.3 Monthly Reservation Trend
**Requirement:** The system shall display a **Monthly Requests** chart showing reservation volume for the past 6 months.

**System Behavior:**
- The chart spans the current month and the 5 preceding months (rolling 6-month window).
- For each month, the count of reservations where `timeStart` falls within that calendar month is displayed as a horizontal bar.
- Month labels use short format: *"Jan '26"*, *"Feb '26"*, etc.
- Bar widths are proportional to `(month_count / max_month_count) × 100%`.
- A minimum bar width of 8% is applied to months with at least 1 reservation for visual clarity.

**Acceptance Criteria:**
- The chart always displays exactly 6 months, including months with zero reservations.
- The current month's bar reflects reservations submitted up to the current date.
- When all months have zero reservations, a message is shown: *"No data yet — submit some requests to see analytics."*

---

#### FR-FM-4.4 Facility Usage Breakdown
**Requirement:** The system shall display a **Facility Usage** ranking showing how many reservations each facility has received, sorted from most to least used.

**System Behavior:**
- For each facility in the system, the count of `Reservation` records linked to that `facilityId` is calculated.
- Results are sorted descending by count and displayed as horizontal bars.
- Each row shows: Facility Name, Type badge, Reservation count.
- The widest bar (most-used facility) occupies 100% width; all others scale proportionally.

**Acceptance Criteria:**
- All registered facilities appear in the list, even those with zero reservations (showing 0 bookings and an empty bar).
- Facility type badges (Sports / Events / Academic) are displayed alongside each facility name.
- The list updates in real time after new bookings are submitted (on next page load).

---

#### FR-FM-4.5 Top Requesting Departments
**Requirement:** The system shall display a **Top Departments** leaderboard showing the five departments with the highest number of reservation submissions.

**System Behavior:**
- Department is derived from `Reservation.user.department` for each booking record.
- The top 5 departments by total reservation count are displayed in ranked order (#1 through #5).
- Each row shows: Rank number, Department name, Reservation count badge.
- Departments with unknown/null department labels are grouped under `"Unknown"`.

**Acceptance Criteria:**
- At most 5 departments are shown (fewer if fewer than 5 distinct departments have submitted requests).
- Rank #1 is the department with the highest count.
- The leaderboard is computed from all historical reservations, not just the current month.

---

#### FR-FM-4.6 Activity Type Breakdown
**Requirement:** The system shall display an **Activity Types** distribution showing the count of reservations per activity classification.

**System Behavior:**
- Activity type is derived from `Reservation.activityType` (values: `student`, `university`, `guest`).
- Each unique activity type is listed with its total count as a badge.
- Results are sorted descending by count.
- Activity type labels are displayed in human-readable format (e.g., `university` → `"University"`, with underscores replaced by spaces and first letter capitalized).

**Acceptance Criteria:**
- All distinct activity types present in the data are listed.
- Counts accurately reflect the total number of reservations per type.
- Unknown or null activity types are grouped under `"Other"`.

---

#### FR-FM-4.7 Admin Role-Specific Dashboard Stats
**Requirement:** The system shall display a **role-aware summary** on the Dashboard home page showing different statistics depending on the user's role.

**System Behavior:**
- **Admin users** see four stat cards: Total Requests (all users), Pending Approvals (awaiting their specific stage), Active Facilities, Active Users.
- **Student/Faculty/Guest users** see four stat cards: Total Requests (own only), Pending (own), Approved (own), Rejected (own).
- **Staff users** (non-admin) see: Pending Approvals count (requests awaiting their approval action), My Requests total.
- "Pending Approvals" for admin/staff is computed by matching the logged-in user's `role` and `subtype` against `WorkflowStage` records where `status = 'pending'` and `roleType` matches.

**Role-to-Stage Mapping for Pending Count:**
| Role/Subtype | Matched WorkflowStage `roleType` |
|---|---|
| `admin: vp_administration` | `'vp-admin'` |
| `admin: gbmo` | `'final-admin'` OR `'final-admin-final'` |
| `staff: venue_coordinator` | `'venue-coordinator'` |
| `staff: accountant` | `'accountant'` |
| `faculty` (any subtype) | `'initial-faculty'` |

**Acceptance Criteria:**
- Admin users never see their own requests in the student-style stats cards.
- The "Pending Approvals" count on the admin dashboard matches the count shown on the Approvals page.
- Non-admin users cannot see system-wide stats (total requests from all users).

---

## 7. Non-Functional Requirements

### NFR-FM-1: Performance — Facility and User Data Load Time
**Requirement:** The facility catalog and user directory shall load and render within **3 seconds** under normal operating conditions.

**Specification:**
- `GET /api/facilities` must respond in ≤ 500ms; client-side render completes within 3 seconds total.
- `GET /api/users` must respond in ≤ 1 second for up to 100 user records.
- The Category Modal in User Management uses client-side filtering only (no additional API calls on search/filter change).

**Acceptance Criteria:**
- Facility catalog renders all 9 UNC venues within 3 seconds on standard broadband.
- User directory search and department filter respond instantaneously (< 100ms, client-side).

---

### NFR-FM-2: Security — Admin-Only Write Access
**Requirement:** All facility and user **create, update, and delete** operations are restricted to authorized admin accounts only.

**Specification:**
- Every `POST`, `PATCH`, `DELETE` request to `/api/facilities`, `/api/users`, and `/api/blocked-dates` verifies the JWT token via `verifyToken(req)`. Unauthenticated requests receive HTTP 401.
- Admin-only operations additionally check `tokenUser.role === 'admin'`; non-admin requests receive HTTP 403.
- UI navigation items (Facility Management, User Management) are conditionally rendered only for admin roles in `Layout.tsx`.

**Acceptance Criteria:**
- A `student` JWT token attempting `POST /api/facilities` receives HTTP 401 or 403.
- The "Add User" and "Block Dates" buttons are not rendered in the DOM for non-admin users.

---

### NFR-FM-3: Data Integrity — Facility Deletion Constraint
**Requirement:** The system must prevent deletion of any facility that has existing reservation records to preserve historical data.

**Specification:**
- Before executing a `DELETE` on a `Facility`, the system checks `COUNT(Reservation WHERE facilityId = id)`.
- If count > 0, the deletion is blocked and the response is HTTP 409: *"Cannot delete facility with existing reservations."*
- GBMO Admin may deactivate the facility (`isAvailable = false`) as an alternative to deletion.

**Acceptance Criteria:**
- Attempting to delete the Sports Palace (which has reservations) returns a 409 error with a descriptive message.
- Setting `isAvailable = false` is always possible regardless of reservation count.

---

### NFR-FM-4: Accuracy — Reporting Calculations
**Requirement:** All percentages, counts, and averages in the Reports dashboard must be **mathematically accurate** and handle edge cases (zero-division, null values) without errors.

**Specification:**
- Approval Rate: if `totalRequests === 0`, display `0%` (no division by zero).
- Average Approval Time: if no approved reservations exist, display `—` (not `NaN` or `0`).
- Monthly Trend: months with zero reservations display an empty bar (0% width), not an error.
- All percentage values are rounded to the nearest whole number using `Math.round()`.

**Acceptance Criteria:**
- A fresh database with zero reservations renders the Reports page without JavaScript errors.
- All KPI cards show meaningful values or explicit `—` placeholders when no data is available.

---

### NFR-FM-5: Usability — Role-Aware Navigation
**Requirement:** Each user role shall see only the navigation items and dashboard widgets relevant to their function.

**Specification:**
Navigation visibility by role:

| Navigation Item | Admin | Faculty/Staff | Student/Guest |
|---|---|---|---|
| Dashboard | ✅ | ✅ | ✅ |
| New Request | ✅ | ✅ | ✅ |
| My Requests | ✅ | ✅ | ✅ |
| Approvals | ✅ (all) | ✅ (own stage) | ❌ |
| All Bookings | ✅ | ❌ | ❌ |
| Calendar | ✅ | ✅ | ❌ |
| Block Dates | ✅ | ❌ | ❌ |
| Equipment Management | ✅ | ✅ (technical only) | ❌ |
| User Management | ✅ | ❌ | ❌ |
| Reports | ✅ | ❌ | ❌ |
| Payments | ✅ | ✅ (accountant) | ✅ (guest) |

**Acceptance Criteria:**
- A `student` user sees no "Block Dates," "User Management," or "Reports" links.
- A `staff: technical` user sees only the Equipment Management page filtered to technical items.
- Navigation items are hidden server-side (not just visually hidden in CSS).

---

## 8. System Constraints

| Constraint | Detail |
|---|---|
| Facility Types | Fixed to three values: `sports`, `events`, `academic` |
| Facility Names | Must be unique across the entire system |
| User Emails | Must be unique; used as the primary login identifier |
| Password Storage | bcrypt hash with 10 salt rounds; plaintext passwords are never stored |
| User Deletion | Cascades to Notifications; Reservations are preserved |
| Facility Deletion | Blocked if any Reservation records reference the facility |
| Reporting Scope | All analytics are computed from live database data; no pre-aggregated tables |

---

## 9. Appendix A — Database Schema Summary (Facility Management Module)

| Model | Key Fields | Purpose |
|---|---|---|
| `Facility` | `id`, `name`, `type`, `capacity`, `isAvailable`, `createdAt` | Master list of reservable venues |
| `BlockedDate` | `id`, `facilityId`, `dateStart`, `dateEnd`, `reason`, `blockedBy`, `createdAt` | Date-range locks per facility |
| `User` | `id`, `email`, `name`, `role`, `subtype`, `department`, `idNumber`, `passwordHash`, `createdAt` | System user accounts for all roles |

---

## 10. Appendix B — API Endpoints (Facility Management Module)

| Method | Endpoint | Description | Authorized Roles |
|---|---|---|---|
| `GET` | `/api/facilities` | Retrieve all facilities | All authenticated users |
| `POST` | `/api/facilities` | Add a new facility | `admin` |
| `PATCH` | `/api/facilities` | Update facility profile or availability | `admin` |
| `DELETE` | `/api/facilities` | Remove a facility (if no reservations) | `admin` |
| `GET` | `/api/blocked-dates` | Retrieve all blocked date ranges | All authenticated users |
| `POST` | `/api/blocked-dates` | Create a new date block | `admin` |
| `DELETE` | `/api/blocked-dates` | Remove a date block | `admin` |
| `GET` | `/api/users` | Retrieve all user accounts | All authenticated users |
| `POST` | `/api/users` | Create a new user account | `admin` |
| `PATCH` | `/api/users` | Update a user account | `admin` |
| `DELETE` | `/api/users` | Delete a user account | `admin` |
| `GET` | `/api/bookings` | Source data for Reports analytics | `admin`, authenticated users (own only) |
