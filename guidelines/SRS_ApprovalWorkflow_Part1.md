# Software Requirements Specification
## Module: Approval and Workflow Management
### F.R.E.A.S. — Facility Reservation and Event Approval System
### University of Nueva Caceres (UNC)

**Document Version:** 1.0  
**System:** F.R.E.A.S. Prototype 1 — React/TypeScript + Node.js + PostgreSQL (Prisma ORM)  
**Date:** May 2026

---

## 1. Introduction

### 1.1 Purpose
This SRS defines the functional and non-functional requirements for the **Approval and Workflow Management Module** of F.R.E.A.S. It covers how approval chains are dynamically generated based on request attributes, how each designated approver reviews and acts on requests at their assigned stage, how the reservation status progresses through the pipeline, and how all decisions are recorded with timestamps and comments.

### 1.2 Scope
This module governs four core capabilities:
1. Dynamic approval chain generation via the Workflow Engine
2. Role-specific approver queue management and action execution
3. Stage-by-stage approval and rejection processing with cascading notifications
4. Approval progress tracking and audit trail display

### 1.3 System Context
Every facility reservation submitted in F.R.E.A.S. is automatically routed through a **dynamic multi-stage approval workflow**. The workflow is not static — it adapts to the request's activity type, requesting department, expected attendance, facility, and class-suspension flag. The complete approval authority chain for UNC is:

| Stage | Approver Role | System `roleType` | Condition |
|---|---|---|---|
| Stage 1 (a) | Department Head / Dean | `initial-faculty` | Always required for student activities |
| Stage 1 (b) | Student Activities Coordinator | `initial-faculty` | Required for `activityType: 'student'` |
| Stage 1 (c) | VP for Academic Affairs | `initial-faculty` | Required if `suspendClasses = true` |
| Stage 1 (d) | VP for Administration | `vp-admin` | Required if `expectedAttendees > 300` |
| Stage 2 | Venue Coordinator | `venue-coordinator` | Always required (venue-specific) |
| Stage 3 | GBMO (Final Administrator) | `final-admin` | Final stage for internal events, Stage 3 for guest |
| Stage 4 | University Accountant | `accountant` | Required for guest payment verification |
| Stage 5 | GBMO (Final Confirmation) | `final-admin-final` | Required for guest final confirmation |

### 1.4 Definitions and Acronyms

| Term | Definition |
|------|-----------|
| WorkflowStage | A single approval node in the chain — a record in the `WorkflowStage` table linked to a `Reservation` |
| `roleType` | The string identifier used to match a `WorkflowStage` to the correct approver role: `initial-faculty`, `venue-coordinator`, `vp-admin`, `final-admin` |
| `status` (Stage) | Current state of a workflow stage: `waiting`, `pending`, `approved`, `rejected` |
| `status` (Reservation) | Aggregate state of the full reservation: `pending`, `approved`, `rejected`, `confirmed`, `expired`, `cancelled` |
| Active Stage | The single stage with `status: 'pending'` — the only stage that can be acted upon at any given time |
| GBMO | General Building Maintenance Office — the final administrative approver |
| SAC | Student Activities Coordinator — a faculty subtype that handles student organization events |
| Routing Table | A configuration object in `WorkflowEngine.tsx` mapping departments, activity types, and venues to specific approver definitions |

### 1.5 References
- `components/WorkflowEngine.tsx` — Dynamic workflow chain generator (singleton class)
- `api/approve.ts` — Stage approval/rejection serverless handler
- `components/FacultyApprovals.tsx` — Approvals UI for faculty and venue coordinator roles
- `components/AdminApprovals.tsx` — Approvals UI for VP Admin and GBMO roles
- `components/ProgressTracker.tsx` — Visual workflow stage progress component
- `prisma/schema.prisma` — `WorkflowStage` model definition
- `lib/schemas.ts` — `approveSchema` Zod validation schema

---

## 2. Overall Description

### 2.1 Module Responsibilities
The Approval and Workflow Management Module is responsible for:
- Calculating and generating the correct approval chain before a reservation is created
- Enforcing that only the designated approver for the currently active stage can act on it
- Sequentially advancing the workflow from stage to stage upon approval
- Terminating the workflow immediately upon any rejection
- Triggering the final reservation state change to `approved` when all stages pass
- Deducting equipment availability upon final approval
- Notifying all relevant parties at every stage transition

### 2.2 User Classes and Their Approval Authority

| User Class | `roleType` They Approve | System Role/Subtype |
|---|---|---|
| Faculty / SAC / Dean | `initial-faculty` | `role: 'faculty'` (any subtype) |
| VP for Administration | `vp-admin` | `role: 'admin', subtype: 'vp_administration'` |
| Venue Coordinator | `venue-coordinator` | `role: 'staff', subtype: 'venue_coordinator'` |
| University Accountant | `accountant` | `role: 'staff', subtype: 'accountant'` |
| GBMO Admin | `final-admin`, `final-admin-final` | `role: 'admin', subtype: 'gbmo'` |

### 2.3 Operating Environment
- **Workflow Engine:** `WorkflowEngine.tsx` — client-side singleton class invoked during form submission
- **Approval API:** `api/approve.ts` — `POST /api/approve` serverless handler
- **UI Components:** `FacultyApprovals.tsx` (faculty + venue coord) and `AdminApprovals.tsx` (VP admin + GBMO)
- **Database:** `WorkflowStage` records in PostgreSQL via Prisma, each linked to a `Reservation`

---

## 3. Key Feature 1: Dynamic Workflow Chain Generation

### 3.1 Feature Description
The `WorkflowEngine` class evaluates each reservation's attributes at submission time and constructs a tailored, ordered sequence of approval stages. This eliminates the need for manual approval routing by administrators.

### 3.2 Functional Requirements

#### FR-AW-1.1 Workflow Engine Class and Routing Table
**Requirement:** The system shall maintain a **centralized Routing Table** that maps departments, activity types, facilities, and special conditions to specific approver definitions, and expose a `generateApprovalChain()` method that produces a fully-ordered stage list for any given request.

**System Behavior:**
- `WorkflowEngine.tsx` exports a singleton `workflowEngine` instance of the `WorkflowEngine` class.
- The `ROUTING_TABLE` constant defines four mapping categories:
  - `departmentHeads`: maps department name strings → approver `{id, name, role, email}` objects
  - `activityTypeApprovers`: maps `'student'` and `'university'` → approver objects
  - `venueCoordinators`: maps facility name strings → venue coordinator approver objects for all 9 UNC venues
  - `specialConditions`: defines `largeEvent` (threshold: 300 attendees) and `classSuspension` rules
- `generateApprovalChain(requestData: RequestData)` accepts:
  ```
  RequestData {
    requestingDepartment: string
    activityType: 'student' | 'university'
    facility: string
    expectedAttendees?: number
    suspendClasses?: boolean
  }
  ```
- Returns an ordered `ApprovalStageDefinition[]` array with `roleType`, `stageName`, `approver`, and `priority` fields.

**Acceptance Criteria:**
- `generateApprovalChain()` never returns an empty array — the minimum chain is always: `[venue-coordinator → final-admin]`.
- The order of stages is always ascending by `priority` (lower priority number = earlier stage).
- The routing table can be updated without modifying the core engine logic.

---

#### FR-AW-1.2 Phase 1 — Initial Faculty Approvers (Dynamic, Multi-Rule)
**Requirement:** The system shall determine the initial faculty approvers using **four independent routing rules** applied simultaneously, with deduplication to prevent the same approver appearing twice.

**System Behavior — `getInitialApprovers(requestData)` rules:**

**Rule 1 — Department Head (Required):**
- Looks up `ROUTING_TABLE.departmentHeads[requestingDepartment]`.
- If found, adds the department head as the first initial approver.
- Supported departments: College Student Council, Information Technology Department, College of Engineering, Career Development Office, College of Business Administration, College of Arts and Sciences, College of Education.
- If the department is not in the routing table, this rule produces no approver (no error thrown).

**Rule 2 — Activity Type Coordinator:**
- For `activityType: 'student'` → adds the Dean of Student Affairs / SAC.
- For `activityType: 'university'` → adds the VP for Academic Affairs.
- Deduplication check: if this approver has the same `id` as the department head already added, they are not added again.

**Rule 3 — Large Event (> 300 Attendees):**
- If `expectedAttendees > 300`, adds the VP for Administration (`roleType: 'vp-admin'`).
- This is the only condition under which a `vp-admin` stage is included in the initial phase.

**Rule 4 — Class Suspension:**
- If `suspendClasses === true`, adds the VP for Academic Affairs.
- Deduplication check: if this VP was already added by Rule 2, they are not added again.

**Deduplication Logic:** A `Set<string>` of approver IDs tracks all added approvers. Before pushing any approver, the engine checks `approverIds.has(approver.id)`.

**Acceptance Criteria:**
- A student event from the "College of Engineering" adds: Dean of Engineering (Rule 1) + Dean of Student Affairs (Rule 2) = 2 initial stages.
- A student event with `expectedAttendees: 350` adds the VP for Administration as an additional initial stage (3 initial stages).
- A request with `suspendClasses: true` that already added the VP for Academic Affairs via Rule 2 does NOT add them again (deduplication works).
- A university event from an unknown department adds only the University Events Coordinator (Rule 2 only).

---

#### FR-AW-1.3 Phase 2 — Venue Coordinator Stage (Fixed Position)
**Requirement:** The system shall always include a **Venue Coordinator** approval stage at a fixed position after all initial faculty approvers, with the specific coordinator determined by the requested facility.

**System Behavior — `getVenueCoordinator(facility)` method:**
- Looks up `ROUTING_TABLE.venueCoordinators[facility]` using the exact facility display name.
- Returns the mapped venue coordinator approver object.
- If the facility name is not found in the table (e.g., classroom or grounds), returns a generic fallback:
  ```
  { id: 'coord-general', name: 'Facilities Coordinator', role: 'Venue Coordinator', email: 'coord.facilities@unc.edu.ph' }
  ```
- Venue coordinator mappings for all 9 UNC venues:

| Facility | Coordinator Name |
|---|---|
| Sports Palace | Sports Palace Coordinator |
| Covered Court A / B | Covered Court Coordinator |
| Student Pavilion | Student Pavilion Coordinator |
| Chapel | Chapel Coordinator |
| Social Hall | Social Hall Coordinator |
| AVR / E-Library | AVR Coordinator |
| AVR-EA | AVR-EA Coordinator |
| Dance Studio | Dance Studio Coordinator |

**Acceptance Criteria:**
- The Venue Coordinator stage always appears after all initial-faculty stages and before the final-admin stage.
- Booking the Sports Palace routes the Venue Coordinator stage to the "Sports Palace Coordinator."
- Booking an unlisted venue (e.g., "Lobby - Main Building") routes to the fallback "Facilities Coordinator."

---

#### FR-AW-1.4 Phase 3 — Final Administrator Stage (Always Last)
**Requirement:** The system shall always append the **GBMO Final Administrator** as the last stage in every approval chain, regardless of any other conditions.

**System Behavior:**
- The final stage is always created with:
  ```
  roleType: 'final-admin'
  stageName: 'Final Administrator'
  approver: ROUTING_TABLE.finalAdministrator
  ```
- `ROUTING_TABLE.finalAdministrator` is:
  ```
  { id: 'admin-gbmo', name: 'GBMO Administrator', role: 'Central Administrator', email: 'admin.gbmo@unc.edu.ph' }
  ```

**Acceptance Criteria:**
- Every generated chain has exactly one `final-admin` stage.
- The `final-admin` stage always has the highest `priority` value (i.e., it is always last).
- There is no request type that skips the final administrator stage.

---

#### FR-AW-1.5 Stage Conversion to Database Format
**Requirement:** The system shall convert the `ApprovalStageDefinition[]` array returned by the engine into Prisma-compatible nested create data before submitting the reservation.

**System Behavior (in `RequestForm.tsx` → `handleSubmit()`):**
- The `ApprovalStageDefinition[]` array is mapped to `WorkflowStage` create objects:
  ```
  approvalStages = workflowChain.map((stage, index) => ({
    stageOrder: index + 1,       // 1-indexed sequential order
    stageName:  stage.stageName, // Human-readable name
    roleType:   stage.roleType,  // Programmatic role identifier
    status:     index === 0 ? 'pending' : 'waiting'  // Only first stage is active
  }))
  ```
- These are passed to `POST /api/bookings` as `workflowStages` in the request body.
- The API creates them atomically with the `Reservation` via Prisma nested create.

**Acceptance Criteria:**
- `stageOrder` values are consecutive integers starting from 1.
- Exactly one stage has `status: 'pending'` at creation time (the first stage).
- All remaining stages have `status: 'waiting'`.
- Stage data is validated by `createBookingSchema` (Zod) before database insertion.
