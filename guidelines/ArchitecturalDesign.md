# Architectural Design
## F.R.E.A.S. — Facility Reservation and Event Approval System
### University of Nueva Caceres (UNC)

**Document Version:** 1.0  
**Date:** May 2026  
**Prepared by:** F.R.E.A.S. Development Team

---

## 1. Introduction

Every student who has ever tried to reserve the Sports Palace for an organization event knows how the old process feels: print a form, get it signed by five different people across three buildings, and hope nothing falls through the cracks. F.R.E.A.S. was built to fix exactly that.

The Facility Reservation and Event Approval System is a web-based platform designed for the University of Nueva Caceres. It brings together the entire lifecycle of a facility reservation — from the moment a student fills out a request form, all the way through multi-level approvals, equipment preparation, and payment confirmation — into a single, unified digital experience. This document describes how the system is built: the layers it is made of, how those layers talk to each other, and why each design decision was made.

---

## 2. Architectural Style and Philosophy

F.R.E.A.S. follows a **three-tier client-server architecture**, which is the industry-standard approach for web applications that need to serve many different users with different roles simultaneously. Think of it as three clearly separated rooms in a building:

- The **front room** (Presentation Tier) is what every user sees and interacts with — the buttons, forms, calendars, and dashboards in their browser.
- The **middle room** (Application Tier) is where the actual business logic lives — the rules that determine who can approve what, how conflicts are checked, and what notifications to send.
- The **back room** (Data Tier) is where all information is safely stored and retrieved — the database that remembers every reservation, every approval decision, and every payment record.

This separation is intentional. It means the team can update the user interface without touching the database, add a new API endpoint without rebuilding the front end, and scale each layer independently as the university's needs grow.

### Guiding Principles

The architecture was designed with five core values in mind:

1. **Role Awareness** — The system always knows who is logged in and what they are allowed to do. A student should never see the admin dashboard, and a faculty approver should never be able to act on a stage that belongs to the VP for Administration.

2. **Transparency** — Every action leaves a trail. Approvals are timestamped. Equipment returns are logged. Payment verifications are recorded with the name of the staff member who performed them. Nobody has to guess what happened or when.

3. **Automation** — Manual routing of approval forms is eliminated. The system automatically determines the correct approval chain the moment a reservation is submitted, based on the event's details.

4. **Simplicity for the User** — Despite the complexity happening behind the scenes, the experience for a student submitting a request is a clean, guided five-step form. They should never need to read a manual.

5. **Reliability** — Because the system handles real university operations, it must be dependable. Data is stored in a production-grade cloud database. The API layer validates every input before touching the database. Failed submissions give clear error messages rather than silent failures.

---

## 3. System Overview Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                    PRESENTATION TIER                            │
│                  (Browser / React App)                          │
│                                                                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│  │ Request  │  │Approvals │  │Equipment │  │   Reports &  │   │
│  │   Form   │  │  Queue   │  │Management│  │   Calendar   │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘   │
│        │              │             │               │           │
│        └──────────────┴─────────────┴───────────────┘           │
│                             │                                   │
│                    React Router / JWT Auth                      │
└─────────────────────────────┼───────────────────────────────────┘
                              │  HTTPS Requests
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    APPLICATION TIER                             │
│               (Vercel Serverless Functions)                     │
│                                                                 │
│  /api/bookings   /api/approve   /api/equipment   /api/payments  │
│  /api/facilities /api/users     /api/blocked-dates              │
│  /api/notifications             /api/blocked-dates              │
│                                                                 │
│         JWT Verification → Input Validation (Zod)              │
│              → Business Logic → Prisma ORM                      │
└─────────────────────────────┼───────────────────────────────────┘
                              │  SQL Queries
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      DATA TIER                                  │
│              (Neon PostgreSQL — Cloud Database)                 │
│                                                                 │
│  User  Facility  Reservation  WorkflowStage  Equipment          │
│  EquipmentRequest  BlockedDate  Payment  Notification  AuditLog │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Tier 1 — The Presentation Layer (What Users See)

### 4.1 Technology

The front end is built with **React 18** and **TypeScript**. React was chosen because it excels at building interactive, state-driven user interfaces — exactly what is needed for a multi-step reservation form where changing a field on one step should instantly update the review summary on another. TypeScript adds an extra safety layer by catching data-type errors before the code even runs.

The application is styled using **Tailwind CSS** utility classes and a component library called **shadcn/ui**, which provides polished, accessible UI primitives (buttons, dialogs, dropdowns, calendars) that the team customized to match UNC's color scheme (deep red `#C41E3A` and white).

### 4.2 Application Routing

Navigation between pages is handled by **React Router v6**. Each page corresponds to a distinct route:

| Route | Page | Who Can Access |
|---|---|---|
| `/login` | Login page | Public (unauthenticated) |
| `/dashboard` | Home dashboard with role-aware stats | All logged-in users |
| `/new-request` | Five-step reservation form | All roles |
| `/my-requests` | Personal reservation history | All roles |
| `/approvals` | Approval queue for the logged-in approver | Faculty, Staff, Admin |
| `/all-bookings` | System-wide reservation list | Admin only |
| `/calendar` | Visual facility schedule calendar | Faculty, Staff, Admin |
| `/equipment` | Equipment inventory management | Admin, Technical Staff |
| `/facilities` | Facility catalog and date blocking | Admin |
| `/users` | User account management | Admin |
| `/payments` | Payment verification dashboard | Admin (Accountant), Guest |
| `/reports` | Analytics and usage reports | Admin |

### 4.3 Authentication in the Browser

When a user logs in, the server responds with a **JSON Web Token (JWT)**. The browser stores this token in `localStorage` under the key `freas_token`. Every subsequent API request automatically includes this token in the `Authorization: Bearer <token>` HTTP header through a shared `fetchWithAuth()` utility.

The token encodes the user's `id`, `email`, `role`, and `subtype`. This means the front end can immediately read who the user is and what role they have — without making an extra API call — and use that information to decide which navigation items to show or hide.

If the token is missing, expired, or invalid, the user is automatically redirected to the login page.

### 4.4 Key UI Components

**The Five-Step Request Form** (`RequestForm.tsx`) is the centerpiece of the user experience. It is broken into focused sub-components to keep the code manageable:

- **Step 1 — Activity Details:** The user picks their event type, gives it a name, selects one or more dates on an interactive calendar (with dates closer than 5 days from today disabled automatically), and fills in the department and time slot.
- **Step 2 — Venue & Attendees:** The user picks a venue category (major venues, covered courts, classrooms, lobby, grounds) and the specific location within that category.
- **Step 3 — Resources & Equipment:** The user selects physical resources, ICT equipment, and GBMO inventory items. Inventory items show live availability counts pulled directly from the database.
- **Step 4 — Personnel Services:** The user checks which staff types they need (security, electrician, janitorial, sound system operator, etc.).
- **Step 5 — Review & Submit:** A complete read-only summary of all entries is shown. Submitting requires a double-confirmation dialog to prevent accidents.

A floating progress indicator appears when the user scrolls down, showing their current step in miniature and offering a quick way to scroll back to the top.

---

## 5. Tier 2 — The Application Layer (Where the Rules Live)

### 5.1 Technology

The back end runs as **serverless functions** deployed on **Vercel**. Serverless means there is no persistent server process running 24/7. Instead, each API endpoint is an independent function that spins up when a request arrives and shuts down after responding. This approach is cost-effective for a university-scale system with predictable, non-continuous traffic patterns.

Each function lives in the `/api` directory and is triggered by HTTP requests from the front end.

### 5.2 The Request Lifecycle

Every request from the browser follows the same journey through the application layer:

```
Browser Request
      │
      ▼
1. JWT Verification (verifyToken)
      │ — If token invalid → HTTP 401 Unauthorized
      ▼
2. Role/Permission Check
      │ — If role not permitted → HTTP 403 Forbidden
      ▼
3. Input Validation (Zod Schema)
      │ — If validation fails → HTTP 400 Bad Request + error details
      ▼
4. Business Logic Execution
      │ — Conflict checks, workflow generation, equipment validation
      ▼
5. Database Operation (Prisma ORM)
      │ — If DB error → HTTP 500 Internal Server Error
      ▼
6. Side Effects
      │ — Create notifications, update audit logs, send alerts
      ▼
7. HTTP Response (JSON)
      └── Success: HTTP 200/201 + data
```

### 5.3 API Endpoints

| Endpoint | HTTP Methods | Purpose |
|---|---|---|
| `/api/bookings` | GET, POST, PATCH, DELETE | Fetch, create, edit, and cancel reservations |
| `/api/approve` | POST | Submit an approve or reject decision on a workflow stage |
| `/api/facilities` | GET, POST | List and create facility records |
| `/api/equipment` | GET, POST, PATCH, DELETE | Manage equipment inventory |
| `/api/blocked-dates` | GET, POST, DELETE | Manage facility date blocks |
| `/api/users` | GET, POST, PATCH, DELETE | Manage user accounts |
| `/api/payments` | GET, POST, PATCH | Manage payment records and verification |
| `/api/notifications` | GET, PATCH | Fetch and mark notifications as read |
| `/api/auth/login` | POST | Authenticate user and return JWT |

### 5.4 Authentication: How Identities Are Verified

Authentication is handled through **JSON Web Tokens (JWT)** using the `jsonwebtoken` library. When a user logs in:

1. The API looks up the user by email in the database.
2. The submitted password is compared against the stored **bcrypt hash** (using `bcryptjs.compare()`). Passwords are never stored in plain text — only their cryptographic hash is kept.
3. If the credentials match, the server signs a JWT containing `{ id, email, role, subtype }` with a secret key stored in an environment variable.
4. The token is returned to the browser, where it is stored and attached to all future requests.

The `verifyToken(req)` utility reads the `Authorization` header, verifies the signature, and returns the decoded user object — or `null` if the token is invalid or expired.

### 5.5 The Workflow Engine: Smart Approval Routing

One of the most sophisticated parts of the application layer is the **Workflow Engine** (`WorkflowEngine.tsx`). Rather than requiring an administrator to manually assign approvers for every reservation, the engine calculates the full approval chain automatically the moment a request is submitted.

The engine reads four properties of the request and applies four routing rules:

**Rule 1 — Department Head:**
If the requesting department is recognized (e.g., "College of Engineering"), the corresponding department head or dean is added as the first approver.

**Rule 2 — Activity Type Coordinator:**
Student activities always require the Student Activities Coordinator (SAC/Dean of Student Affairs). University events require the VP for Academic Affairs instead.

**Rule 3 — Large Event (over 300 attendees):**
Any event expecting more than 300 people triggers an additional approval from the VP for Administration, because large events have campus-wide logistical implications.

**Rule 4 — Class Suspension:**
If the event requires suspension of regular classes, the VP for Academic Affairs is added to ensure academic scheduling is properly considered.

After applying all applicable rules (with a deduplication check to prevent the same person appearing twice), the engine appends two fixed stages that every request must pass through:
- The **Venue Coordinator** for the specific facility being reserved.
- The **GBMO Final Administrator**, who gives the last approval before the event is confirmed.

**Guest Route exception:** 
If the activity type is for external guests, the engine overrides the standard phases and forces a specific 5-stage sequential workflow: Student Activities Coordinator → Venue Coordinator → Final Administrator (Initial check + Invoice creation) → Accountant (Payment verification) → Final Administrator (Final confirmation).

This chain is created atomically with the reservation itself — all stages are saved in a single database transaction so there is never a reservation without a complete approval chain.

### 5.6 Input Validation with Zod

All incoming API data is validated using **Zod**, a TypeScript-first schema validation library. Before any database operation is attempted, the request body is checked against a schema that defines exactly what fields are required, what types they must be, and what values are acceptable.

For example, the booking creation schema ensures that `timeStart` is a valid date string, `expectedAttendees` is a non-negative integer, and `activityType` is one of the three accepted values. If any field fails validation, the API immediately returns a `400 Bad Request` response with a detailed list of exactly which fields are invalid and why — making it easy for the front end to show specific, helpful error messages.

---

## 6. Tier 3 — The Data Layer (Where Information Lives)

### 6.1 Technology

All data is stored in a **PostgreSQL** database hosted on **Neon**, a serverless cloud PostgreSQL provider. Neon was chosen because it offers on-demand scaling, automatic backups, and a generous free tier suitable for academic projects — while being fully compatible with production-grade PostgreSQL features like foreign key constraints, transactions, and indexing.

The application communicates with the database through **Prisma ORM**, which sits between the application logic and the raw database. Prisma provides several important benefits:

- **Type Safety:** Every database model has a corresponding TypeScript type, so the compiler catches mismatches before they become runtime bugs.
- **Readable Queries:** Instead of writing raw SQL, the team writes readable Prisma queries (`prisma.reservation.findMany({ where: { status: 'pending' } })`).
- **Migration Management:** Schema changes are tracked as migration files, giving the team a clear history of every database change.
- **Automatic Relations:** Prisma resolves relationships automatically, so fetching a reservation also brings along the linked user, facility, and workflow stages in a single call.

### 6.2 The Database Schema

The database consists of eleven tables, each responsible for a distinct type of information:

| Table | What It Stores |
|---|---|
| `User` | Every person who has an account — students, faculty, staff, admins, and guests |
| `Facility` | The nine UNC venues available for reservation |
| `Reservation` | Every reservation request, from the moment it is submitted to the moment it is completed |
| `WorkflowStage` | The individual approval stages that make up each reservation's approval chain |
| `Equipment` | The inventory of items (chairs, microphones, projectors, etc.) managed by GBMO |
| `EquipmentRequest` | The link between a reservation and specific equipment items it needs |
| `BlockedDate` | Date ranges during which specific facilities are unavailable |
| `Payment` | Payment records for guest reservations, including official receipt information |
| `ReservationPersonnel` | The support staff roles (janitorial, security, electrician, etc.) requested for each event |
| `Notification` | Alert messages sent to users at each significant event in the reservation lifecycle |
| `AuditLog` | An immutable record of every significant data change, with timestamps and the name of who performed the action |

### 6.3 How the Tables Relate

At the heart of the data model is the **Reservation** table. Almost everything in the system is connected to it:

- A reservation is created by one **User** and targets one **Facility**.
- It spawns multiple **WorkflowStage** records (one per approval step).
- It may include multiple **EquipmentRequest** records (one per item needed).
- It may require multiple **ReservationPersonnel** records (one per staff type needed).
- It may generate a **Payment** record (for guest events that carry a fee).
- It generates multiple **Notification** records as it moves through the approval process.

The **User** table also connects outward to **AuditLog** (every change is traced to a person) and to **Notification** (every alert is directed at a person).

The **Facility** table connects to **BlockedDate** (date ranges when the facility is unavailable).

The **Equipment** table connects to **EquipmentRequest** (tracking which items are reserved by which events).

---

## 7. Cross-Cutting Concerns

These are the aspects of the system that affect every layer, not just one.

### 7.1 Security

Security in F.R.E.A.S. operates on three levels:

**Level 1 — Authentication:** Nobody can access any page or API endpoint without a valid JWT. The token expires, and an expired token forces the user back to the login page.

**Level 2 — Authorization:** Even authenticated users cannot do everything. Every sensitive API operation checks the user's `role` and `subtype` before proceeding. A student's JWT cannot trigger an admin-only endpoint. A faculty member's token cannot approve a GBMO stage.

**Level 3 — Data Ownership:** For operations that modify individual records (editing or cancelling a reservation, for example), the system additionally checks that the requesting user is the owner of that record. User A cannot cancel User B's reservation — not because of their role, but because the reservation does not belong to them.

Passwords are protected by **bcrypt** with ten salt rounds. Even if someone were to access the raw database, the stored hashes are computationally infeasible to reverse into original passwords.

All network communication uses **HTTPS**, ensuring that data in transit is encrypted.

### 7.2 Notifications

The notification system is how the system keeps everyone informed without requiring constant manual checking. Notifications are created server-side — automatically, as a side effect of other operations — and stored in the `Notification` table.

Users see their notifications in a bell-icon **Notification Center** in the navigation bar. Unread notifications are highlighted, and clicking one marks it as read. The types of events that trigger notifications include:

- A reservation being submitted (the submitter gets a confirmation)
- A workflow stage being approved (the submitter gets a progress update; the next approver gets an action alert)
- A reservation being rejected (the submitter gets the rejection reason)
- A payment deadline approaching (an automated reminder)
- Personnel being assigned to an event (the relevant staff member gets a heads-up)

### 7.3 Audit Logging

The `AuditLog` table provides an immutable record for accountability. Whenever a significant data change occurs — a payment being verified, equipment stock being updated, a damaged item being recorded — a log entry is written with:

- The action taken (using a descriptive constant like `PAYMENT_VERIFIED`)
- The type and ID of the record that changed
- A JSON snapshot of the record's state before and after the change
- The email of the person who performed the action
- The exact timestamp

This audit trail serves two purposes: it helps administrators investigate questions like "who changed this payment status and when?" and it satisfies academic and institutional accountability requirements for managing university property.

---

## 8. Deployment Architecture

F.R.E.A.S. is deployed on **Vercel**, a cloud platform optimized for modern web applications. The deployment works as follows:

```
Developer pushes code to GitHub repository
          │
          ▼
Vercel detects the push and automatically triggers a build
          │
          ▼
React app is compiled into static files (HTML, CSS, JS bundles)
Static files are distributed to Vercel's global CDN edge network
          │
          ▼
API functions (/api/*) are deployed as serverless functions
on Vercel's infrastructure (Node.js runtime)
          │
          ▼
All functions connect to the Neon PostgreSQL cloud database
using a connection string stored in a Vercel environment variable
```

Because the front end is served from Vercel's Content Delivery Network (CDN), the application loads quickly for users anywhere in the Philippines — the files are served from the nearest geographic edge node. The API functions, meanwhile, scale automatically based on demand: during busy enrollment and event planning seasons, more function instances spin up to handle the load without any manual intervention.

Environment-sensitive values (database connection string, JWT secret key) are stored as **environment variables** in Vercel's secure secrets management — never hardcoded in the source code.

---

## 9. System Interaction Flow: A Student Books a Venue

To make the architecture concrete, here is the complete journey of a single reservation request:

```
1. STUDENT logs in
   → Browser sends POST /api/auth/login with email + password
   → Server verifies bcrypt hash, returns JWT
   → Browser stores JWT in localStorage

2. STUDENT fills out the 5-step reservation form
   → Step 1: picks dates, time, activity type, department
   → Step 2: selects Sports Palace, enters 200 attendees
   → Step 3: requests 50 chairs + 1 microphone (live stock shown)
   → Step 4: requests security staff + electrician
   → Step 5: reviews everything, clicks Submit → confirmation dialog

3. STUDENT confirms → Browser sends POST /api/bookings
   → WorkflowEngine generates chain:
      Stage 1: Dean of Student Affairs (initial-faculty)
      Stage 2: Sports Palace Coordinator (venue-coordinator)
      Stage 3: GBMO Administrator (final-admin)
   → Prisma creates Reservation + 3 WorkflowStages + 2 EquipmentRequests
      + 2 ReservationPersonnel records (all in one transaction)
   → Notification created: "Request Submitted ✅" → Student
   → Notification created: "New Request Needs Your Review" → all Faculty users

4. FACULTY APPROVER logs in, sees notification, opens Approvals page
   → Their queue shows the student's request with "Your Turn" badge
   → Clicks Approve → enters optional comments → confirms
   → Browser sends POST /api/approve { stageId, action: 'approve' }
   → Server marks Stage 1 as approved (approvedAt = now)
   → Server activates Stage 2 (status: 'pending')
   → Notification: "Stage 1 Approved" → Student
   → Notification: "Ready for Your Review" → all Venue Coordinators

5. VENUE COORDINATOR approves Stage 2
   → Same process; Stage 3 (GBMO) is activated

6. GBMO ADMIN approves Stage 3 (final stage)
   → Server marks Stage 3 as approved
   → Server updates Reservation.status = 'approved'
   → Server decrements Equipment.available for each requested item
      (50 chairs: available -= 50; microphone: available -= 1)
   → Notification: "Request Fully Approved! 🎉" → Student

7. EVENT DAY — STAFF prepares equipment
   → Staff opens Equipment Management, marks chairs as 'prepared'
   → EquipmentRequest.status = 'prepared', preparedBy = staff email
   → AuditLog entry created: EQUIPMENT_PREPARED

8. AFTER EVENT — STAFF records returns
   → Chairs returned in good condition → status = 'returned_good'
   → Equipment.available += 50 (stock restored)
   → AuditLog entry: EQUIPMENT_RETURNED_GOOD
```

---

## 10. Technology Stack Summary

| Layer | Technology | Purpose |
|---|---|---|
| **UI Framework** | React 18 + TypeScript | Interactive, type-safe user interface |
| **UI Components** | shadcn/ui + Tailwind CSS | Polished, accessible component library |
| **Routing** | React Router v6 | Client-side page navigation |
| **Form Validation** | React state + custom validators | Step-level form validation |
| **HTTP Client** | Fetch API (via `fetchWithAuth`) | Authenticated API communication |
| **Backend Runtime** | Node.js (Vercel Serverless) | API function execution environment |
| **API Validation** | Zod | Runtime input validation and type inference |
| **Authentication** | JSON Web Tokens (jsonwebtoken) | Stateless session management |
| **Password Security** | bcryptjs | One-way password hashing (10 salt rounds) |
| **ORM** | Prisma 5 | Type-safe database access and migration management |
| **Database** | PostgreSQL (Neon Cloud) | Persistent relational data storage |
| **Deployment** | Vercel | CI/CD pipeline, CDN, serverless function hosting |
| **Workflow Logic** | WorkflowEngine class (custom) | Dynamic approval chain generation |
| **Notifications** | Server-side Prisma inserts | Automated in-app alert creation |
| **Audit Trail** | AuditLog model + Prisma | Immutable change history |

---

## 11. Design Decisions and Their Rationale

### Why Serverless Instead of a Traditional Server?
A traditional web server runs continuously, consuming resources even when no one is using it. For a university system with irregular usage patterns — heavy during event planning seasons, quiet during holidays — serverless is a better fit. Vercel's serverless functions run only when needed and scale automatically when multiple requests arrive simultaneously.

### Why PostgreSQL Instead of a Document Database?
The data in F.R.E.A.S. is highly relational. A reservation connects to a user, a facility, multiple workflow stages, multiple equipment requests, multiple personnel roles, and potentially a payment. These relationships are exactly what relational databases like PostgreSQL are designed for. A document database would require duplicating data or performing complex application-level joins, which introduces inconsistency risks.

### Why JWT Instead of Session Cookies?
Serverless functions are stateless by nature — they do not maintain server-side sessions between requests. JWT is the natural fit because the entire session state (user identity and role) is encoded in the token itself, which the browser sends with every request. The server does not need to look up a session in a database; it simply verifies the token's cryptographic signature.

### Why a Dynamic Workflow Engine Instead of a Fixed Approval Chain?
UNC has different approval requirements for different types of events. A small student organization activity in a classroom needs different approvers than a large external event at the Sports Palace that requires class suspension. Hardcoding a fixed chain would require administrative reconfiguration every time the university's policies change. The `WorkflowEngine` class makes the routing logic explicit, configurable, and easy to extend — changing a routing rule is a matter of updating the `ROUTING_TABLE` object.

### Why Zod for Validation?
Zod was chosen over alternative validation libraries because it integrates seamlessly with TypeScript. When a Zod schema is defined, it automatically infers the TypeScript type of the validated data — so the same schema that validates the request body at runtime also tells the TypeScript compiler exactly what shape the data will have after validation. This eliminates a whole class of bugs where the validated type and the assumed type diverge.
