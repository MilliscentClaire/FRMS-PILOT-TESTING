## 4. Key Feature 2: Role-Specific Approver Queue Management

### 4.1 Feature Description
Each approver role has a dedicated queue that shows only the reservations relevant to their stage. The system enforces strict role-based filtering so approvers cannot see or act on stages outside their authority. Faculty/Venue Coordinator users use `FacultyApprovals.tsx`; VP Admin and GBMO users use `AdminApprovals.tsx`.

### 4.2 Functional Requirements

#### FR-AW-2.1 Approver Queue Filtering
**Requirement:** The system shall display to each approver only the reservations that include a `WorkflowStage` matching their role, and shall highlight which requests are **currently awaiting their action**.

**System Behavior:**
- Both `FacultyApprovals.tsx` and `AdminApprovals.tsx` fetch all reservations via `GET /api/bookings`.
- Client-side filtering with `getMyStage(request)` identifies the relevant stage for the logged-in user:
  - **Venue Coordinator** (`role: 'staff', subtype: 'venue_coordinator'`): matches stages where `roleType === 'venue-coordinator'`
  - **Faculty** (`role: 'faculty'`): matches stages where `roleType === 'initial-faculty'` or `stageName` contains `'student activities'`, `'dean'`, `'sac'`, or `'faculty'`
  - **Accountant** (`role: 'staff', subtype: 'accountant'`): matches stages where `roleType === 'accountant'`
  - **VP Admin** (`role: 'admin', subtype: 'vp_administration'`): matches stages where `roleType === 'vp-admin'`
  - **GBMO** (`role: 'admin', subtype: 'gbmo'`): matches stages where `roleType === 'final-admin'` OR `roleType === 'final-admin-final'`
- Three tabs are displayed on each approvals page:
  1. **Awaiting My Review** (`myPendingRequests`): reservations where `status === 'pending'` AND my stage has `status === 'pending'`
  2. **I've Reviewed** (`myReviewedRequests`): reservations where my stage has `status === 'approved'` or `'rejected'`
  3. **All Assigned to Me** (`allMyRequests`): all reservations containing any stage matching my role

**Acceptance Criteria:**
- A faculty approver does NOT see reservations that have no `initial-faculty` stage in their chain.
- The "Awaiting My Review" tab count badge updates immediately after any approve/reject action.
- A venue coordinator sees only `venue-coordinator` stage requests; they cannot see or act on `final-admin` stages.

---

#### FR-AW-2.2 "Your Turn" Indicator
**Requirement:** The system shall clearly indicate to the approver which requests are **currently awaiting their specific action** using a visual "Your Turn" badge.

**System Behavior:**
- `isMyTurn(request)` returns `true` only when:
  - The request has a stage matching the user's role
  - That stage has `status === 'pending'` (it is the currently active stage)
- A green **"Your Turn"** badge is rendered on any request card where `isMyTurn` returns `true`.
- If the user's stage exists but has `status === 'waiting'` (upstream stages not yet approved), an informational alert is shown: *"This request is currently at Stage [N] ([StageName]). You will be able to review it when it reaches Stage [myStageOrder]."*
- If the user's stage is `'approved'` or `'rejected'`, the card shows the action timestamp with a checkmark (approved) or X (rejected).

**Acceptance Criteria:**
- The "Your Turn" badge only appears when it is literally the approver's turn in the active chain.
- An approver whose stage is `'waiting'` sees the request in "All Assigned to Me" but NOT in "Awaiting My Review."
- The informational alert message includes the correct current stage name and the approver's own stage number.

---

#### FR-AW-2.3 Request Card Display
**Requirement:** Each reservation in the approver queue shall display a **structured Request Card** showing all relevant information and the current workflow progress.

**System Behavior:**
The `RequestCard` component renders:
- Requesting user's name and overall reservation status badge (`In Progress` / `Fully Approved` / `Rejected`)
- User's department and role
- Stage count badge (e.g., "3 stages") — displayed in `AdminApprovals.tsx`
- **Approval Progress tracker** (`ProgressTracker` component) showing all stages in order with their statuses
- Event details grid: Facility, Date, Time, Expected Attendees
- Event purpose/description
- Equipment needed (if any)
- **Current Active Stage** info box (blue background): Stage number, stage name, `roleType` label
- **"Your Role" info box** (blue background): shows the approver's specific stage number, their `roleType`, and action timestamp if already acted
- Approve and Reject buttons (only shown when `isMyTurn === true` and `request.status === 'pending'`)
- Submission timestamp and last-update timestamp at the bottom

**Status Badge Mapping:**
| Reservation `status` | Badge Text | Badge Color |
|---|---|---|
| `pending` | "In Progress" | Yellow |
| `approved` | "Fully Approved" | Green |
| `rejected` | "Rejected" | Red (destructive) |
| other | status string | Secondary (gray) |

**Acceptance Criteria:**
- The `ProgressTracker` always shows all stages in their correct order.
- The "Your Role" blue box is visible for all requests in the approver's queue, regardless of whether it is currently their turn.
- Approve and Reject buttons are completely absent from the DOM when `isMyTurn === false`.

---

#### FR-AW-2.4 Admin Approvals — VP Admin and GBMO Role Separation
**Requirement:** The `AdminApprovals.tsx` component shall correctly differentiate between **VP for Administration** and **GBMO** admin users, showing each only the stages they are authorized to act on.

**System Behavior:**
- `isVPAdmin = currentUser.subtype === 'vp_administration'`
- `isGBMO = currentUser.subtype === 'gbmo'` (or no subtype, as fallback)
- `getMyStage(request)`:
  - If VP Admin → matches stages where `roleType === 'vp-admin'`
  - If Accountant → matches stages where `roleType === 'accountant'`
  - If GBMO → matches pending stage `final-admin` or `final-admin-final`
- `isCurrentApprover(request)` checks that:
  1. `request.status === 'pending'`
  2. The currently active stage (`status === 'pending'`) has a `roleType` matching the user's role
- The admin stats dashboard shows:
  - **My Pending Queue**: count of `pendingRequests.filter(r => isCurrentApprover(r))`
  - **Approved**: total count of all `approved` reservations (system-wide)
  - **Rejected**: total count of all `rejected` reservations (system-wide)
- The Admin page has four tabs: **Pending**, **Approved**, **Rejected**, **All Requests**
- The **Pending** tab shows ALL pending reservations (not just ones currently at their stage), so admins have full system visibility.

**Acceptance Criteria:**
- A VP Admin user cannot approve a `final-admin` stage — the Approve/Reject buttons are absent.
- A GBMO user cannot approve a `vp-admin` stage — the Approve/Reject buttons are absent.
- Both VP Admin and GBMO see all pending reservations in the "Pending" tab for situational awareness.
- The "My Pending Queue" KPI card count accurately reflects only the requests where it is currently that specific admin's turn.

---

#### FR-AW-2.5 Admin and Accountant Payment Dialogs (Guest Workflow)
**Requirement:** The approval dialogs in `AdminApprovals.tsx` shall dynamically adapt to support invoicing (for GBMO) and payment recording (for Accountant) when processing the Guest workflow.

**System Behavior:**
- **GBMO Invoice Generation (Stage 3):** When a GBMO user approves the initial `final-admin` stage of a 5-stage workflow, the approval dialog presents a **Generate Guest Invoice** builder. The admin can add dynamic line items (e.g., Facility Rental Fee, Aircon Fee). Upon approval, `POST /api/payments` is called to create the invoice record.
- **Accountant Verification (Stage 4):** When the Accountant acts on their stage, the dialog enforces mandatory input of the **OR Number**, **Amount Paid**, and **Date & Time of Payment**. They can also view the invoice details created by the GBMO. Upon approval, `PATCH /api/payments` records the verification.

---

## 5. Key Feature 3: Stage Approval and Rejection Processing

### 5.1 Feature Description
When an approver submits an approve or reject action, the `POST /api/approve` handler executes the complete stage-transition logic: recording the decision, activating the next stage or finalizing the reservation, and triggering all relevant notifications. This is the core transactional engine of the module.

### 5.2 Functional Requirements

#### FR-AW-3.1 Approve Action — Stage Transition
**Requirement:** When an approver approves the currently active stage, the system shall mark that stage as approved, activate the next stage, and send the appropriate notifications.

**System Behavior (`POST /api/approve` with `action: 'approve'`):**

**Step 1 — Validation:**
- `approveSchema` (Zod) validates: `{ stageId: string, action: 'approve'|'reject', comments?: string, userEmail: string }`.
- The stage is fetched with its full reservation, user, facility, and all sibling stages.
- If the stage does not exist → HTTP 404.
- If `stage.status !== 'pending'` → HTTP 400: *"This stage is currently '[status]' and cannot be acted upon. Only 'pending' stages can be approved or rejected."*

**Step 2 — Mark Stage Approved:**
```
prisma.workflowStage.update({
  where: { id: stageId },
  data: { status: 'approved', comments, approvedAt: new Date() }
})
```

**Step 3 — Activate Next Stage (if exists):**
- Finds `nextStage` where `stageOrder === currentStage.stageOrder + 1`.
- Updates: `{ status: 'pending' }`.
- Calls `findApproversByStage(nextStage)` to locate all users matching the next stage's `roleType`.
- Creates a `Notification` for each next-stage approver:
  - `type: 'pending'`, `title: 'Request Ready for Your Review'`
  - `message: 'A reservation for "[facility]" by [user.name] has passed Stage [N] and now needs your approval (Stage [N+1]: [stageName]).'`
- Creates a `Notification` for the reservation owner:
  - `type: 'approval'`, `title: 'Stage [N] Approved'`
  - `message: 'Your reservation for "[facility]" has been approved by [stageName]. Now pending: [nextStageName].'`

**Step 4 — Final Stage Approved (no next stage):**
- If `nextStage` is `undefined` (all stages complete):
  - Updates reservation: `{ status: 'approved' }`
  - **Deducts equipment availability** for all `EquipmentRequest` records linked to the reservation:
    ```
    prisma.equipment.update({ data: { available: { decrement: quantityRequested } } })
    ```
  - Creates a `Notification` for the reservation owner:
    - `type: 'approval'`, `title: 'Request Fully Approved! 🎉'`
    - `message: 'Your reservation for "[facility]" has been fully approved by all stages. Your event is confirmed!'`

**Acceptance Criteria:**
- Approving a non-final stage activates exactly the next stage (stageOrder + 1).
- Approving the final stage changes `Reservation.status` from `'pending'` to `'approved'`.
- Equipment `available` is decremented only upon final-stage approval, not at intermediate stages.
- The reservation owner receives a progress notification at every stage approval.
- Next-stage approvers receive a notification when it becomes their turn.

---

#### FR-AW-3.2 Reject Action — Workflow Termination
**Requirement:** When an approver rejects the currently active stage, the system shall mark that stage as rejected, immediately set the entire reservation to `rejected` status, and notify the requester with the rejection reason.

**System Behavior (`POST /api/approve` with `action: 'reject'`):**

**Step 1 — Mark Stage Rejected:**
```
prisma.workflowStage.update({
  where: { id: stageId },
  data: { status: 'rejected', comments, approvedAt: new Date() }
})
```
- Note: `approvedAt` is used as a generic action timestamp for both approve and reject decisions.

**Step 2 — Terminate Reservation:**
```
prisma.reservation.update({
  where: { id: reservation.id },
  data: { status: 'rejected' }
})
```
- All remaining `waiting` stages are left in their `waiting` state — they are not activated or rejected.

**Step 3 — Notify Requester:**
- Creates a `Notification`:
  - `type: 'rejection'`, `title: 'Request Rejected'`
  - `message: 'Your reservation for "[facility]" has been rejected at Stage [N] ([stageName]).[comments ? " Reason: " + comments : ""]'`

**Step 4 (Admin Only) — Alternative Facility Suggestion:**
- In `AdminApprovals.tsx`, the rejection dialog includes an optional **"Alternative Facility Suggestion"** text input.
- If filled, the suggestion is appended to the rejection reason:
  ```
  finalReason = rejectionReason + "\n\nSuggested Alternative Facility: " + alternativeFacility
  ```
- This combined string is sent as `comments` in the API call and stored in `WorkflowStage.comments`.

**Acceptance Criteria:**
- Rejecting at Stage 1 immediately sets `Reservation.status = 'rejected'`; Stage 2, 3, etc. remain `'waiting'`.
- The rejection reason is required for both faculty and admin rejections — the "Reject" button is disabled until the text area is non-empty.
- The rejection reason is stored in `WorkflowStage.comments` and visible to the requester in the tracking view.
- Rejecting from GBMO with an alternative facility suggestion appends the suggestion to the stored comments.

---

#### FR-AW-3.3 Approver Resolution by Stage
**Requirement:** The system shall resolve the correct set of approver users from the database based on the next stage's `roleType`, to target notifications accurately.

**System Behavior — `findApproversByStage(stage)` helper in `api/approve.ts`:**

| Priority | Condition | Query |
|---|---|---|
| 1 | `roleType === 'initial-faculty'` OR stageName contains `'student activities'`, `'sac'`, `'dean'` | `WHERE role = 'faculty'` |
| 2 | `roleType === 'vp-admin'` OR stageName contains `'vp'`, `'vice president'` | `WHERE role = 'admin' AND subtype = 'vp_administration'` |
| 3 | `roleType === 'venue-coordinator'` OR stageName contains `'venue coord'` | `WHERE role = 'staff' AND subtype = 'venue_coordinator'` |
| 4 | `roleType === 'final-admin'` OR stageName contains `'gbmo'`, `'final admin'` | `WHERE role = 'admin' AND subtype = 'gbmo'` |
| 5 (fallback) | None of the above match | `WHERE role = 'admin'` |

- All matching users receive the notification — if three users have `role: 'faculty'`, all three receive the pending review notification.

**Acceptance Criteria:**
- Activating a `venue-coordinator` stage sends notifications only to users with `subtype: 'venue_coordinator'`.
- Activating a `final-admin` stage sends notifications only to GBMO admin users.
- If no users match a stage's role query, no notifications are sent (no error is thrown).

---

#### FR-AW-3.4 Approval Action Dialogs
**Requirement:** All approval and rejection actions shall be initiated through **confirmation dialogs** that show the relevant reservation details and require explicit user confirmation before the API call is made.

**Approve Dialog (both `FacultyApprovals.tsx` and `AdminApprovals.tsx`):**
- Triggered by clicking "Approve" on a request card.
- Displays: facility name, event date, current stage number and name.
- Optional **Comments** textarea (free text, no minimum length).
- Two buttons: "Cancel" (closes dialog without action) and "Approve" (green, calls `confirmApprove()`).

**Reject Dialog (both components):**
- Triggered by clicking "Reject" on a request card.
- Displays: facility name, event date, and *"This action will stop the approval workflow."* warning.
- **Reason for Rejection** textarea — **required** (non-empty); "Reject Request" button is `disabled` until text is entered.
- A helper note: *"This reason will be visible to the requester and will help them understand why their request was rejected."*
- **Admin-only**: Additional optional "Alternative Facility Suggestion" text input in the reject dialog.
- Two buttons: "Cancel" and "Reject Request" (destructive/red variant).

**Acceptance Criteria:**
- Clicking "Approve" without opening the dialog is impossible — the dialog is always shown first.
- Submitting a rejection without entering a reason is blocked (button remains disabled).
- The dialog shows the correct facility name and date for the selected request.
- Closing the dialog resets the comment/reason fields to empty.

---

## 6. Key Feature 4: Approval Progress Tracking and Audit Trail

### 6.1 Feature Description
This feature provides a visual and data representation of the full approval history for every reservation. Approvers, administrators, and requesters can all see the state of each stage, who approved/rejected, and when — creating a transparent and immutable audit trail.

### 6.2 Functional Requirements

#### FR-AW-4.1 Workflow Progress Tracker Component
**Requirement:** The system shall render a **visual progress tracker** for every reservation showing all stages in order with color-coded status indicators.

**System Behavior (`ProgressTracker.tsx`):**
- Accepts `stages: WorkflowStage[]` (ordered by `stageOrder`) and a `variant` prop (`'compact'` or `'full'`).
- Each stage is rendered as a step with:
  - Stage number and name (`stageName`)
  - `roleType` human-readable label: `'👨‍🏫 Faculty Approval'`, `'🏢 Venue Approval'`, `'🏛️ VP Administration Approval'`, `'✅ Final Approval'`
  - Status indicator:
    - `approved` → green checkmark + `approvedAt` timestamp
    - `rejected` → red X + `approvedAt` timestamp + `comments`
    - `pending` → yellow/amber pulsing indicator ("Currently Active")
    - `waiting` → gray circle ("Waiting")
- In `'compact'` variant (used in request cards), stages are shown in a condensed horizontal or vertical strip.

**Acceptance Criteria:**
- All `workflowStages` for a reservation are rendered in ascending `stageOrder` order.
- An approved stage shows the exact timestamp of approval.
- A rejected stage shows both the timestamp and the rejection reason/comments.
- The `'waiting'` and `'pending'` states are visually distinct (color and/or animation).

---

#### FR-AW-4.2 Stage Action Timestamp Recording
**Requirement:** The system shall record a precise **timestamp** on every stage decision (approve or reject) using the `approvedAt` field.

**System Behavior:**
- On both approve and reject actions, `approvedAt: new Date()` is set on the `WorkflowStage` record.
- `approvedAt` is a single field used for both approve and reject timestamps (generic action timestamp).
- The timestamp is stored in UTC and displayed in the user's local timezone in the UI.
- `comments` stores the approver's notes for approvals (optional) or rejection reason (required).

**Data Mapping:**
```
WorkflowStage {
  status    → 'approved' | 'rejected'
  approvedAt → DateTime (UTC, set at time of action)
  comments   → string? (approval notes OR rejection reason)
}
```

**Acceptance Criteria:**
- `approvedAt` is never null for stages with `status: 'approved'` or `'rejected'`.
- `approvedAt` remains null for stages with `status: 'pending'` or `'waiting'`.
- Timestamps are displayed in the user's local timezone in all UI components.

---

#### FR-AW-4.3 Reservation Owner Notification at Each Stage
**Requirement:** The reservation owner shall receive an **automatic notification** at every stage transition — both for approvals (intermediate and final) and rejections.

**Notification Events and Messages:**

| Event | `type` | `title` | `message` |
|---|---|---|---|
| Submission | `submission` | "Request Submitted ✅" | "Your reservation for '[facility]' has been submitted and is pending approval." |
| Intermediate Approval | `approval` | "Stage [N] Approved" | "Your reservation for '[facility]' has been approved by [stageName]. Now pending: [nextStageName]." |
| Final Approval | `approval` | "Request Fully Approved! 🎉" | "Your reservation for '[facility]' has been fully approved by all stages. Your event is confirmed!" |
| Rejection (any stage) | `rejection` | "Request Rejected" | "Your reservation for '[facility]' has been rejected at Stage [N] ([stageName]). Reason: [comments]" |

**Acceptance Criteria:**
- The requester's Notification Center shows stage approval notifications as each stage is completed.
- The "Request Fully Approved" notification appears only when the final stage (`final-admin`) is approved.
- The rejection notification includes the rejection reason when `comments` is non-empty.
- Notifications are created within the same API response cycle as the stage update (no async delay).

---

#### FR-AW-4.4 Approver Role-Based Permission Notice
**Requirement:** The approvals UI shall display a **role-based permission notice** to all approvers, clearly stating that they can only act on their designated stages.

**System Behavior (in `FacultyApprovals.tsx`):**
- An amber-colored `Alert` banner is displayed at the top of the approvals page:
  - *"Role-Based Permissions: You can only approve or reject requests at stages where you are the assigned approver. Requests at other stages are not accessible to you."*
- The page header dynamically labels the user's role:
  - Venue Coordinator → `"Review facility requests assigned to you as Venue Coordinator"`
  - SAC Faculty → `"Review facility requests assigned to you as Student Activities Coordinator"`
  - Dean Faculty → `"Review facility requests assigned to you as Dean — [Department]"`
  - Other faculty → `"Review facility requests assigned to you as [Department] or Faculty Member"`

**System Behavior (in `AdminApprovals.tsx`):**
- The page header dynamically states:
  - VP Admin → `"🏛️ VP for Administration — you approve Stage 2 (VP Admin) requests"`
  - GBMO → `"✅ GBMO — you approve the final stage of all facility requests"`

**Acceptance Criteria:**
- The permission notice is always visible at the top of `FacultyApprovals.tsx`.
- The role label in the page header accurately reflects the logged-in user's role and subtype.
- A VP Admin user sees "VP Administration" context; a GBMO user sees "GBMO" context.

---

## 7. Non-Functional Requirements

### NFR-AW-1: Performance — Approval Response Time
**Requirement:** The `POST /api/approve` handler shall complete all stage updates, next-stage activation, and notification creation within **5 seconds** for any reservation with up to 6 workflow stages.

**Specification:**
- Database operations are sequential Prisma calls (not batched transactions in current implementation).
- Stage update + next-stage activation + notifications complete within a single serverless function invocation.
- The API response includes the fully-updated reservation via a re-fetch (`prisma.reservation.findUnique` with all includes).

**Acceptance Criteria:**
- The approver's UI updates within 5 seconds of clicking "Approve" or "Reject."
- The requester's Notification Center shows the new notification within 10 seconds (on next poll/refresh).

---

### NFR-AW-2: Security — Stage Action Authorization
**Requirement:** The `POST /api/approve` endpoint shall enforce that only authenticated users can submit approval actions, and shall not validate the approver's role server-side against the stage's `roleType`.

**Current Specification:**
- `verifyToken(req)` is called on every request; unauthenticated requests receive HTTP 401.
- The API does NOT currently validate that `tokenUser.role` matches the `stage.roleType` before executing the action. This authorization is enforced at the UI level only (`isMyTurn()`, `isCurrentApprover()`).
- The `status !== 'pending'` guard prevents acting on already-decided stages.

**Security Constraint Note:**
> The current implementation relies on UI-layer role enforcement. A future enhancement should add server-side role-to-stage matching validation in `POST /api/approve` to prevent cross-role API manipulation.

**Acceptance Criteria:**
- Unauthenticated requests receive HTTP 401.
- Acting on a stage with `status !== 'pending'` receives HTTP 400.
- The UI correctly hides Approve/Reject buttons from non-authorized approvers.

---

### NFR-AW-3: Data Integrity — Stage Status Immutability
**Requirement:** Once a `WorkflowStage` has been set to `approved` or `rejected`, its status **cannot be changed** by any subsequent API call.

**Specification:**
- The `POST /api/approve` handler checks `stage.status !== 'pending'` and returns HTTP 400 for any non-pending stage.
- This prevents re-approving, un-approving, or changing the decision on an already-decided stage.
- The `Reservation` status cannot be reverted from `approved` to `pending` through the approval API.

**Acceptance Criteria:**
- Calling `POST /api/approve` on a stage with `status: 'approved'` returns HTTP 400.
- No API path exists to revert a workflow stage decision once made.

---

### NFR-AW-4: Notification Reliability
**Requirement:** Every stage transition shall generate the correct notifications for both the requester and the next-stage approvers without failure.

**Specification:**
- Notification creation is done synchronously within the approval handler, not as a background job.
- If notification creation fails (DB error), the error is caught at the handler level but the stage update is not rolled back (notifications are best-effort in the current implementation).
- Each approver role query returns all matching users; if a role has 0 users, no notifications are sent (no error).

**Acceptance Criteria:**
- At least the requester notification is created on every approve/reject action.
- Next-stage approver notifications are sent to all users matching the stage's `roleType`.
- Missing notifications do not prevent the stage transition from completing.

---

### NFR-AW-5: Usability — Clear Turn Indicator
**Requirement:** Approvers shall never be confused about whether it is their turn to act on a given request. The system shall provide unambiguous visual cues at all times.

**Specification:**
- "Your Turn" badge: visible only when `isMyTurn === true`.
- "Awaiting My Review" tab count badge: always accurate, updates after every action.
- Blue informational panel in the request card shows the approver's specific stage status (waiting / pending / approved / rejected) with exact timestamps.
- The Approve and Reject buttons are completely absent (not just disabled) when it is not the approver's turn.

**Acceptance Criteria:**
- An approver with 3 requests in "Awaiting My Review" sees count badge `3`.
- After approving one request, the count updates to `2` without page reload.
- An approver who has already acted on a request sees their action timestamp in the "Your Role" info box.

---

## 8. System Constraints

| Constraint | Detail |
|---|---|
| Stage Mutability | Only stages with `status: 'pending'` can be approved or rejected |
| Stage Ordering | Stages are activated strictly in ascending `stageOrder` — no skipping |
| Final Stage Effect | Approving the final-admin stage sets `Reservation.status = 'approved'` and decrements equipment availability |
| Rejection Effect | Rejecting any stage immediately sets `Reservation.status = 'rejected'`; remaining stages stay `'waiting'` |
| Approver Resolution | Notifications target all users matching the stage's `roleType` — not a single named approver |
| Role-Type Mapping | UI role-to-stage matching is done client-side; server-side currently only checks stage `status === 'pending'` |

---

## 9. Appendix A — Approval Workflow Data Model

| Model | Key Fields | Purpose |
|---|---|---|
| `WorkflowStage` | `id`, `stageOrder`, `stageName`, `roleType`, `status`, `comments`, `approvedAt`, `reservationId` | Single node in the approval chain |
| `Reservation` | `id`, `status`, `userId`, `facilityId` | Parent record; `status` reflects aggregate workflow outcome |
| `Notification` | `id`, `type`, `title`, `message`, `userId`, `reservationId`, `read`, `createdAt` | Alert records created at each stage transition |

---

## 10. Appendix B — Stage Routing Logic Summary (WorkflowEngine)

```
generateApprovalChain(requestData):
  Phase 1 — Initial Faculty Stages (dynamic, may be 0–4 stages):
    Rule 1: departmentHeads[requestingDepartment]           → always if dept is in table
    Rule 2: activityTypeApprovers[activityType]             → always (student or university)
    Rule 3: specialConditions.largeEvent (attendees > 300)  → add VP for Administration
    Rule 4: specialConditions.classSuspension (if true)     → add VP for Academic Affairs
    [Deduplication by approver.id]

  Phase 2 — Venue Coordinator (always 1 stage):
    venueCoordinators[facility] → facility-specific coordinator
    [Fallback: general Facilities Coordinator if not mapped]

  Phase 3 — Final Administrator (always 1 stage for internal):
    finalAdministrator → GBMO Administrator (fixed)

  Guest Route (5 stages specifically for `activityType === 'guest'`):
    Stage 1: Student Activities Coordinator ('initial-faculty')
    Stage 2: Venue Coordinator ('venue-coordinator')
    Stage 3: Final Administrator Initial Approval ('final-admin')
    Stage 4: Accountant Payment Verification ('accountant')
    Stage 5: Final Administrator Final Confirmation ('final-admin-final')

Total stages = Phase1.count + 1 (venue) + 1 (final) = minimum 2, maximum ~6 (or exactly 5 for Guest)
```

---

## 11. Appendix C — API Endpoints (Approval & Workflow Module)

| Method | Endpoint | Description | Authorized Roles |
|---|---|---|---|
| `POST` | `/api/approve` | Submit approve or reject action for a workflow stage | All authenticated users (UI-enforced role restriction) |
| `GET` | `/api/bookings` | Fetch all reservations with `workflowStages` for queue display | All authenticated users |
