## 5. Key Feature 3: Payment Management and Verification (Manual Process)

### 5.1 Feature Description
This feature manages the billing and manual payment verification workflow for **external clients (guests)**. The guest approval workflow is a specific **5-stage process**. Because UNC uses a physical cashier for all monetary transactions, the system does not process payments directly. Instead:
1. After the Venue Coordinator approves (Stage 2), the **Final Administrator (GBMO) performs an initial check** (Stage 3).
2. Upon Stage 3 approval, the system generates a billing invoice for the guest.
3. The guest prints the invoice, pays manually at the cashier, and uploads proof of payment.
4. The **Accountant** (Stage 4) waits to verify the uploaded payment evidence.
5. Once verified by the Accountant, the **Final Administrator (GBMO) gives the final confirmation** (Stage 5), formally confirming the reservation.
It is implemented in `PaymentManagement.tsx`, `PaymentRecording.tsx`, and `api/payments.ts`.

### 5.2 Functional Requirements

#### FR-3.1 Automatic Rental Summary Calculation
**Requirement:** The system shall automatically calculate a **Rental Summary** that adds the base facility fee plus the individual rental costs for each piece of requested equipment.

**System Behavior:**
- When the **Final Administrator (GBMO) approves Stage 3**, the system computes:  
  `Total Amount Due = Facility Base Fee + Σ (Equipment.rentalFee × EquipmentRequest.quantityRequested)`
- The result is stored in `Payment.amountDue` (type: `Float`), formatted to two decimal places (e.g., Php 1,500.00).
- The Rental Summary is displayed as a line-item breakdown: facility fee on one row, each equipment item on its own row with unit cost × quantity = subtotal, and a grand total.
- `Payment` record is created via `POST /api/payments` (or internally during stage advancement) with `{ reservationId, amountDue, notes }`.

**Data Mapping:**
```
Payment {
  reservationId  → Reservation.id
  amountDue      → calculated total (Float, 2 decimal places)
  paymentStatus  → 'unpaid' (default)
  paymentDeadline → createdAt + 48h or 72h (configurable)
}
```

**Acceptance Criteria:**
- Total amount is accurate to two decimal places.
- Line-item breakdown is visible to both the client and GBMO staff.
- If no equipment is requested, the total equals the facility base fee only.

---

#### FR-3.2 Downloadable Billing Invoice and Payment Instruction Slip
**Requirement:** The system shall generate a **Downloadable Billing Invoice** and **Payment Instruction Slip** in PDF format that the external client can print and take to the university cashier for manual payment.

**System Behavior:**
- A "Download Invoice" button triggers PDF generation containing:
  - UNC header and FREAS system branding
  - Client name, event purpose, facility, and event date/time
  - Itemized list: Facility fee + each equipment item with unit price, quantity, and subtotal
  - Grand total (`Payment.amountDue`)
  - Payment deadline date and time
  - Cashier payment instructions: *"Present this invoice at the UNC Cashier's Office. Pay the amount due in cash and obtain your Official Receipt (OR)."*
  - Field for the cashier to stamp/sign as payment reference
- The Payment Instruction Slip is a condensed single-page version for the cashier counter.

**Acceptance Criteria:**
- PDF is generated client-side or server-side and triggers a browser download.
- All monetary values on the PDF match the system's `Payment.amountDue` exactly.
- PDF includes the reservation ID and payment deadline prominently.

---

#### FR-3.3 Payment Evidence Upload Portal
**Requirement:** The system shall provide a **Payment Evidence Upload** portal where external clients must input the Official Receipt (OR) Number, Date of Payment, and Amount Paid.

**System Behavior:**
- The portal presents three mandatory fields:
  1. **OR Number** → saved to `Payment.orNumber` (String)
  2. **Date of Payment** → saved to `Payment.paymentDate` (DateTime)
  3. **Amount Paid** → saved to `Payment.amountPaid` (Float)
- All three fields must be filled before the system enables the "Upload Receipt Image" section (see FR-3.4).
- The portal is only accessible to users with `role: 'guest'` (external clients).
- Data is submitted via `PATCH /api/payments` with `{ id, orNumber, paymentDate, amountPaid }`.

**Acceptance Criteria:**
- All three fields are marked as required; an attempt to submit with any field empty shows a validation error.
- The OR Number field accepts alphanumeric characters only.
- Amount Paid field validates that the entered amount is a positive number greater than zero.

---

#### FR-3.4 Mandatory Receipt Image Upload
**Requirement:** The system shall require mandatory **Image Upload** of the physical receipt before the "Submit Proof of Payment" button becomes active.

**System Behavior:**
- An image upload input (accepts JPEG, PNG; max 5 MB) is displayed below the text fields.
- The "Submit Proof of Payment" button is rendered in a disabled state until:
  1. All three fields (FR-3.3) are filled and valid, **AND**
  2. An image file has been selected/uploaded.
- Upon successful upload, the image URL or file path is saved to `Payment.receiptPhotoUrl`.
- A thumbnail preview of the uploaded image is shown to the client before submission.

**Acceptance Criteria:**
- Submitting without an image is blocked at the UI level (button disabled) and at the API level (server-side validation).
- Accepted image formats: JPEG, PNG.
- Maximum file size: 5 MB; files exceeding this limit show an error message.
- The uploaded image is visible to the GBMO/Accountant staff on the verification dashboard.

---

#### FR-3.5 Payment Verification Dashboard (Staff Side)
**Requirement:** The system shall provide a **Payment Verification Dashboard** for GBMO staff and Accountant staff to view all uploaded payment proofs, with the ability to click **"Verify Payment"** or **"Reject Payment"** (with a reason box).

**System Behavior:**
- The dashboard (`PaymentManagement.tsx`) displays all `Payment` records where `paymentStatus = 'paid'` (evidence uploaded, awaiting verification), sorted by submission date (oldest first).
- Each row shows: Client Name, Reservation ID, Facility, Amount Due, Amount Paid, OR Number, Date of Payment, Receipt Image (thumbnail with click-to-expand), and Action Buttons.
- **"Verify Payment"** button:
  - Updates `Payment.paymentStatus` to `'verified'`
  - Sets `Payment.verifiedBy` to the logged-in staff member's name
  - Sets `Payment.verifiedAt` to `now()`
  - Triggers the approval of the **Accountant's workflow stage (Stage 4)**, which automatically advances the reservation to the **Final Administrator (Stage 5)** for final confirmation.
  - Creates an `AuditLog` entry: `action: 'PAYMENT_VERIFIED'`
  - Sends a "Payment Confirmed" notification to the client (FR-4.3)
- **"Reject Payment"** button:
  - Opens a modal with a mandatory "Reason" text box (e.g., *"Blurry photo"*, *"Incorrect OR number"*)
  - Updates `Payment.paymentStatus` to `'rejected'`
  - Saves the reason to `Payment.rejectionReason`
  - Sends a "Payment Rejected" notification to the client with the reason included

**Role-Based Access:**
- Only `role: 'admin', subtype: 'gbmo'` and `role: 'staff', subtype: 'accountant'` can see the verification buttons.
- `role: 'guest'` (external client) sees only their own payment status; they cannot see any other client's payment data nor access the verification buttons (NFR-5).

**Acceptance Criteria:**
- Verifying a payment automatically changes the parent reservation status to `'confirmed'`.
- Rejecting without entering a reason is blocked by a validation error.
- The client receives a notification immediately upon verification or rejection.
- The receipt image is visible on the dashboard as a thumbnail with a click-to-enlarge option.

---

#### FR-3.6 Workflow Advancement on Payment Verification
**Requirement:** The system shall automatically advance the reservation's workflow to the final stage once the Accountant staff verifies the payment.

**System Behavior:**
- The status transition is triggered automatically within the same database transaction as the payment verification action.
- The system executes a Prisma transaction that atomically:
  1. Updates `Payment.paymentStatus = 'verified'`
  2. Updates the `WorkflowStage` record for the Accountant (Stage 4) to `status = 'approved'`
  3. Updates the `WorkflowStage` record for the Final Administrator (Stage 5) from `waiting` to `pending`
  4. Creates an `AuditLog` entry for the payment verification
  5. Creates a `Notification` for the Final Administrator alerting them that the payment is verified and final confirmation is required.
- The reservation status remains `pending` overall until the Final Administrator completes Stage 5.

**Acceptance Criteria:**
- The workflow stage change happens atomically — either both the payment verification and workflow advancement succeed, or neither does.
- The Final Administrator immediately sees the reservation in their queue for Final Confirmation.

---

#### FR-3.7 Payment Deadline and Auto-Expiry
**Requirement:** The system shall set a **Payment Deadline** (48 or 72 hours after approval) and automatically mark the reservation as **"Expired/Cancelled"** if payment evidence is not uploaded within the deadline.

**System Behavior:**
- When a `Payment` record is first created (triggered by admin approval), `Payment.paymentDeadline` is set to `approvalTimestamp + 72 hours` for standard reservations (configurable to 48 hours for last-minute bookings at the admin's discretion).
- A scheduled job (or a deadline check on the next API call) compares `Payment.paymentDeadline` against the current timestamp:
  - If `now() > paymentDeadline` AND `paymentStatus = 'unpaid'`, the system updates:
    - `Payment.paymentStatus = 'overdue'`
    - `Reservation.status = 'expired'`
  - All `EquipmentRequest` records linked to the reservation have their status set to `'cancelled'`, and the reserved quantities are returned to `Equipment.available`.
- An `AuditLog` entry is created for the auto-expiry action with `action: 'RESERVATION_EXPIRED_PAYMENT_TIMEOUT'`.

**Acceptance Criteria:**
- A reservation not paid within 72 hours of approval is automatically expired.
- Expired reservations release all associated equipment back into the available pool (NFR-2).
- The client receives a notification when their reservation is expired due to non-payment.

---

#### FR-3.8 Manual Payment Recording and Tracking (Staff Side)
**Requirement:** The system shall provide a **Payment Recording** interface for staff to manually generate payment records for approved reservations and log partial or full payments across various payment methods.

**System Behavior:**
- The interface (`PaymentRecording.tsx`) displays all payment records with summary metrics (Total Collected, Outstanding, Unpaid, Partial).
- **Create Payment Record:** Staff can select any reservation currently in the `approved` status that does not yet have a payment record, input the Amount Due, and create a new `Payment` entry.
- **Record Payment:** Staff can log transactions against a payment record by providing:
  1. **Payment Amount** (added to the existing `amountPaid`)
  2. **Payment Method** (`cash`, `bank_transfer`, `gcash`, `check`)
  3. **Receipt Number**
  4. **Optional Notes**
- The system automatically evaluates the `Payment.paymentStatus`:
  - If `Total Amount Paid < Amount Due` → `paymentStatus = 'partial'`
  - If `Total Amount Paid >= Amount Due` → `paymentStatus = 'paid'`

**Acceptance Criteria:**
- Only reservations without an existing payment record can be selected for new record creation.
- Recording a payment correctly accumulates the `amountPaid` and updates the status to `partial` or `paid` automatically.
- Payment methods support multiple avenues beyond cash (e.g., GCash, Bank Transfer).

---

## 6. Key Feature 4: Automated Notification and Alerts

### 6.1 Feature Description
This feature ensures all stakeholders are proactively informed about changes in equipment status, payment events, and approaching deadlines. Notifications are delivered via the in-app notification system (`Notification` model) and, where applicable, via email. The `NotificationCenter.tsx` component renders notifications in real time.

### 6.2 Functional Requirements

#### FR-4.1 Immediate Approval Notification to Client
**Requirement:** The system shall send an **Immediate Email/System Alert** to the student or client as soon as their equipment request (as part of their reservation) is approved by GBMO.

**System Behavior:**
- Triggered when the GBMO admin changes a `WorkflowStage.status` to `'approved'` at the final stage.
- A `Notification` record is created for the requesting user with:
  - `type: 'approval'`
  - `title: 'Reservation Approved'`
  - `message: 'Your reservation for [Facility Name] on [Date] has been approved. Please proceed with payment by [Deadline].'`
  - `reservationId`: linked to the approved reservation
- The notification is immediately visible in the client's Notification Center.
- An email alert is sent to `user.email` with the same content.

**Acceptance Criteria:**
- Notification is created in the same transaction as the approval action.
- The notification is visible in the client's Notification Center without needing to reload the page.
- The notification includes the payment deadline date and time.

---

#### FR-4.2 Staff Alert on New Payment Submission
**Requirement:** The system shall alert **GBMO staff and Accountant staff** immediately when a new payment record is submitted by a client for verification.

**System Behavior:**
- Triggered when a `guest` user submits payment evidence (PATCH to `Payment` with OR number, receipt image URL, and amount paid).
- The system creates `Notification` records for all users where `role = 'admin' AND subtype = 'gbmo'` and `role = 'staff' AND subtype = 'accountant'`:
  - `type: 'payment'`
  - `title: 'New Payment Submitted'`
  - `message: '[Client Name] has uploaded payment proof for Reservation [ID]. Please verify at your earliest convenience.'`
- An email alert is sent to each staff recipient's registered email address.

**Acceptance Criteria:**
- All qualifying staff accounts receive the notification.
- Notification is created server-side during the payment submission handler.
- The staff's unread notification count badge increments immediately.

---

#### FR-4.3 Payment Confirmation Alert to Client
**Requirement:** The system shall send a **Payment Confirmation** alert to the client once the staff has successfully verified their manual receipt.

**System Behavior:**
- Triggered within the "Verify Payment" action (FR-3.5).
- A `Notification` record is created for the client:
  - `type: 'payment'`
  - `title: 'Payment Verified – Reservation Confirmed'`
  - `message: 'Your payment of Php [Amount] for Reservation [ID] has been verified. Your reservation for [Facility Name] on [Date] is now CONFIRMED.'`
- An email is sent to the client's registered email with the confirmation details.

**Acceptance Criteria:**
- Notification is created atomically with the payment verification database update.
- The client's reservation status visually updates to "Confirmed" upon receiving this notification.

---

#### FR-4.4 Payment Deadline Reminder Alert
**Requirement:** The system shall send a **Reminder Alert** to the client **24 hours before their payment deadline** if no proof of payment has been uploaded.

**System Behavior:**
- A background process checks all `Payment` records where:
  - `paymentStatus = 'unpaid'`
  - `paymentDeadline - now() <= 24 hours`
  - A reminder has not already been sent (tracked via a `reminderSentAt` flag or checked against existing notifications)
- For each qualifying record, the system creates:
  - `type: 'payment_reminder'`
  - `title: 'Payment Reminder – Action Required'`
  - `message: 'Your payment deadline for Reservation [ID] is in 24 hours ([Deadline DateTime]). Please upload your OR and receipt immediately to avoid cancellation.'`
- The reminder is sent once per reservation (no repeat reminders).

**Acceptance Criteria:**
- Reminder is only sent if `paymentStatus = 'unpaid'` at the time of the check.
- If the client uploads payment between the reminder send time and the deadline, no further reminders are sent.
- The reminder includes the exact deadline date and time, and a direct link/instruction to the payment upload portal.

---

## 7. Non-Functional Requirements

### NFR-1: Concurrency Control
**Requirement:** The system must use a **locking mechanism** to prevent double-allocation of the last available unit of any equipment item.

**Specification:**
- The system shall implement **optimistic concurrency control** using Prisma transactions. When two users simultaneously attempt to reserve the last unit of an item:
  1. The first user to complete the `POST /api/bookings` transaction acquires the decrement on `Equipment.available`.
  2. The second user's request checks `Equipment.available` within the same transaction; if `available < quantityRequested`, the transaction rolls back and the API returns HTTP 409 (Conflict) with the message: *"[Item Name] is now out of stock. Please revise your request."*
- The transaction wraps both the `EquipmentRequest` creation and the `Equipment.available` decrement atomically using `prisma.$transaction([...])`.

**Acceptance Criteria:**
- Under simultaneous submission by two users, only one succeeds; the other receives an immediate "Out of Stock" response.
- No negative `available` values are possible in the `Equipment` table.
- Race condition is resolved within a single database transaction (no polling required).

---

### NFR-2: Data Integrity — Cascade Equipment Release
**Requirement:** If a facility reservation is **cancelled** (by user or admin), the system must automatically release all associated equipment back into the available pool.

**Specification:**
- The `EquipmentRequest` model uses `onDelete: Cascade` on the `reservationId` foreign key. When a `Reservation` is hard-deleted, all child `EquipmentRequest` records are deleted automatically.
- For soft-cancellations (status set to `'cancelled'` or `'rejected'`), the system executes a trigger (within the cancellation API handler) that:
  1. Queries all `EquipmentRequest` records for the cancelled reservation where `status != 'returned_good'` and `status != 'returned_damaged'`.
  2. For each record, increments `Equipment.available` by `quantityRequested`.
  3. Updates each `EquipmentRequest.status` to `'cancelled'`.
  4. Creates an `AuditLog` entry: `action: 'EQUIPMENT_RELEASED_ON_CANCELLATION'`.

**Acceptance Criteria:**
- Cancelling a reservation with 3 equipment items releases all 3 items' quantities back to stock.
- Released quantities are immediately reflected in the equipment catalog (available for new reservations).
- An audit log entry is created for each equipment release.

---

### NFR-3: Accuracy — Monetary Calculations
**Requirement:** All equipment rental fee and total payment calculations must be accurate to **two decimal places** (e.g., Php 150.00).

**Specification:**
- All monetary fields in the `Payment` model (`amountDue`, `amountPaid`) are stored as `Float` in PostgreSQL.
- Server-side calculation uses `parseFloat(value).toFixed(2)` to enforce two decimal precision before storing.
- Client-side display uses `Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })` for consistent currency formatting.
- The system rejects payment submissions where `amountPaid` has more than two decimal places.

**Acceptance Criteria:**
- Calculated totals match the sum of individual line items to two decimal places.
- No floating-point rounding errors accumulate across line items (validated by automated unit tests).
- PDF invoices display all values in Php format with exactly two decimal places.

---

### NFR-4: Performance — Equipment Availability Load Time
**Requirement:** The equipment availability list must **load and update within 3 seconds** to prevent user frustration during the booking process.

**Specification:**
- The `GET /api/equipment` endpoint (called by the equipment catalog in `RequestForm.tsx`) must respond in ≤ 3 seconds under normal load conditions (< 100 concurrent users).
- Database query optimization: the `Equipment` table query uses an indexed `name` field for ordered retrieval. No joins are required for the catalog display.
- The real-time availability cross-reference (FR-1.2) is computed with a single aggregation query scoped to the user's selected date range, avoiding N+1 query patterns.
- Client-side state is cached for the duration of the form session; the catalog is not re-fetched unless the event date or time changes.

**Acceptance Criteria:**
- Lighthouse Performance score ≥ 70 for the request form page.
- Average API response time for `GET /api/equipment` < 500ms under normal conditions.
- Total time from catalog open to items rendered < 3 seconds on a standard broadband connection.

---

### NFR-5: Security — Role-Based Access Control (RBAC)
**Requirement:** External clients must not be able to see or access payment verification buttons, inventory management pages, or modify equipment prices.

**Specification:**
- Every API endpoint validates the JWT token via `verifyToken(req)`. Requests without a valid token receive HTTP 401.
- Role-based guards are enforced at both the **API level** and **UI level**:

| Protected Resource | Allowed Roles | Blocked Roles |
|---|---|---|
| `PATCH /api/payments` (verify/reject) | `admin:gbmo`, `staff:accountant` | `guest`, `student`, `faculty` |
| `POST /api/equipment` (add new item) | `admin` | All others |
| `DELETE /api/equipment` | `admin` | All others |
| `PATCH /api/equipment` (edit prices via `rentalFee`) | `admin:gbmo` | All others, including `staff:technical` |
| Payment Verification Dashboard UI | `admin:gbmo`, `staff:accountant` | `guest`, `student`, `faculty`, other staff |
| Inventory Management UI | `admin`, `staff:technical` (own category) | `guest`, `student`, `faculty` |

- The `Equipment.rentalFee` field is excluded from the `updateEquipmentSchema` for non-admin roles; any PATCH request attempting to set `rentalFee` from a non-admin account is rejected with HTTP 403.
- UI components conditionally render action buttons based on the `currentUser.role` and `currentUser.subtype` props; sensitive UI sections are not rendered client-side for unauthorized roles.

**Acceptance Criteria:**
- A `guest` user attempting to call `PATCH /api/payments` (verify) directly via API receives HTTP 401 or 403.
- A `guest` user's client-side view shows no "Verify Payment," "Reject Payment," or inventory management controls.
- A `staff:technical` user cannot alter `rentalFee` via the edit panel (field is hidden/disabled in the UI and rejected at the API).

---

### NFR-6: Auditability and Data Retention
**Requirement:** Every change to a payment status or equipment count must be saved in a log showing the date, time, and user. All equipment rental and payment history must be retained for at least **three academic years**.

**Specification:**
- The `AuditLog` model captures:
  - `action` — specific action name (e.g., `PAYMENT_VERIFIED`, `EQUIPMENT_STOCK_UPDATED`, `EQUIPMENT_RETURNED_DAMAGED`)
  - `entityType` — the model affected (`Payment`, `Equipment`, `EquipmentRequest`)
  - `entityId` — UUID of the affected record
  - `oldValue` — JSON string of the record's state before the change
  - `newValue` — JSON string of the record's state after the change
  - `performedBy` — email address of the authenticated user who triggered the action
  - `userId` — UUID foreign key to the `User` record
  - `createdAt` — auto-generated timestamp (UTC)
- Audit log records are **immutable** — no `UPDATE` or `DELETE` operations are permitted on `AuditLog` records by any user role.
- The system enforces a minimum data retention policy of **three (3) academic years** (~36 months) from the date of the log entry. Logs older than this threshold may be archived but must not be purged without explicit administrator approval.
- The `Payment` and `EquipmentRequest` records themselves are retained for the same period.

**Acceptance Criteria:**
- Every action listed in the table below creates a corresponding `AuditLog` entry:

| Action | Trigger |
|--------|---------|
| `PAYMENT_VERIFIED` | Staff clicks "Verify Payment" |
| `PAYMENT_REJECTED` | Staff clicks "Reject Payment" |
| `EQUIPMENT_STOCK_UPDATED` | Staff edits quantity/available/condition |
| `EQUIPMENT_PREPARED` | Staff marks request as "Prepared" |
| `EQUIPMENT_RETURNED_GOOD` | Staff marks return as good condition |
| `EQUIPMENT_RETURNED_DAMAGED` | Staff marks return as damaged |
| `EQUIPMENT_RELEASED_ON_CANCELLATION` | System auto-releases on cancellation |
| `RESERVATION_EXPIRED_PAYMENT_TIMEOUT` | System auto-expires on deadline |

- Querying `AuditLog` by `entityId` returns the complete change history for any equipment or payment record.
- No `AuditLog` record can be deleted through any user-facing API endpoint.

---

## 8. System Constraints

| Constraint | Detail |
|---|---|
| Payment Method | Cash only at UNC Cashier; no online payment gateway integration |
| Client Type for Payment | Payment module applies exclusively to `role: 'guest'` (external clients); internal users (students, faculty) are not billed |
| Equipment Category Limit | Five fixed categories: Audio-Visual, Furniture, Sports, Technical, Other |
| Reservation Dependency | Equipment requests cannot exist without a parent reservation |
| Concurrent Users | System designed for < 100 simultaneous active users in the initial prototype |
| File Upload | Receipt images stored as URL references; physical file storage is managed externally (e.g., Vercel Blob or similar service) |

---

## 9. Appendix A — Database Schema Summary (Resource Allocation Module)

| Model | Key Fields | Purpose |
|---|---|---|
| `Equipment` | `id`, `name`, `category`, `quantity`, `available`, `condition`, `rentalFee`, `location`, `notes` | Master inventory catalog |
| `EquipmentRequest` | `id`, `reservationId`, `equipmentId`, `quantityRequested`, `quantityApproved`, `specialInstructions`, `status`, `staffNote`, `preparedBy`, `returnedAt` | Per-item request line tied to a reservation |
| `Payment` | `id`, `reservationId`, `amountDue`, `amountPaid`, `paymentStatus`, `orNumber`, `receiptPhotoUrl`, `paymentDeadline`, `verifiedBy`, `verifiedAt`, `rejectionReason` | Payment lifecycle for external clients |
| `AuditLog` | `id`, `action`, `entityType`, `entityId`, `oldValue`, `newValue`, `performedBy`, `userId`, `createdAt` | Immutable change history log |
| `Notification` | `id`, `type`, `title`, `message`, `read`, `userId`, `reservationId`, `createdAt` | In-app and email alert records |

---

## 10. Appendix B — API Endpoints (Resource Allocation Module)

| Method | Endpoint | Description | Authorized Roles |
|---|---|---|---|
| `GET` | `/api/equipment` | Retrieve all equipment with stock counts | All authenticated users |
| `POST` | `/api/equipment` | Add new equipment item | `admin` |
| `PATCH` | `/api/equipment` | Update equipment fields (quantity, condition, etc.) | `admin`, `staff:technical` |
| `DELETE` | `/api/equipment` | Remove equipment from inventory | `admin` |
| `GET` | `/api/payments` | Retrieve all payment records | `admin:gbmo`, `staff:accountant` |
| `POST` | `/api/payments` | Create payment record for a reservation | `admin:gbmo` |
| `PATCH` | `/api/payments` | Update payment (evidence upload, verify, reject) | `guest` (evidence), `admin:gbmo`/`staff:accountant` (verify) |
| `GET` | `/api/notifications` | Fetch notifications for a user | Authenticated user (own only) |
| `PATCH` | `/api/notifications` | Mark notification(s) as read | Authenticated user (own only) |
| `DELETE` | `/api/notifications` | Clear all notifications for a user | Authenticated user (own only) |
