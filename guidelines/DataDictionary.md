# Data Model — Data Dictionary
## F.R.E.A.S. — Facility Reservation and Event Approval System
### University of Nueva Caceres (UNC)

**Document Version:** 1.0  
**Database:** PostgreSQL via Prisma ORM  
**Date:** May 2026

---

## Notation Key

| Notation | Meaning |
|---|---|
| `+` | Concatenation (AND — all components are present) |
| `[element]` | Optional component (may or may not be present) |
| `{element}` | Repeating component (one or more occurrences) |
| `("A", "B")` | Enumeration — one of the listed values |
| `[A-Z, a-z]` | Character set — alphabetic characters |
| `[0-9]` | Character set — numeric digits |
| `[A-Z, a-z, 0-9]` | Alphanumeric characters |
| `UUID` | System-generated universally unique identifier |
| `DateTime` | ISO 8601 timestamp (e.g., `2026-05-12T10:00:00Z`) |
| `Boolean` | True or False |
| `Float` | Decimal number (e.g., `1500.00`) |
| `Int` | Whole non-negative integer |

---

## 1. User

```
User Information = User ID + Email + Full Name + Role +
                   [Subtype] + [Department] + [ID Number] +
                   Password Hash + Created At + Updated At

User ID          = UUID
Email            = Local Part + "@" + Domain
                   Local Part  = {[A-Z, a-z, 0-9, ".", "_", "-"]}
                   Domain      = {[A-Z, a-z, 0-9, "."]}
                   Example     = "jdoe@unc.edu.ph"

Full Name        = Last Name + ", " + First Name + [" " + Middle Name]

Last Name        = {[A-Z, a-z, " ", "-", "'"]}
First Name       = {[A-Z, a-z, " ", "-", "'"]}
Middle Name      = {[A-Z, a-z, " ", "-", "'"]}

Role             = ("student" | "faculty" | "staff" | "admin" | "guest")

Subtype          = Admin Subtype | Staff Subtype | Student Subtype | Faculty Subtype
Admin Subtype    = ("gbmo" | "vp_administration")
Staff Subtype    = ("venue_coordinator" | "technical" | "janitorial" | "security" |
                    "electrician" | "sound_operator" | "generator_operator" |
                    "ict_technician" | "accountant")
Student Subtype  = ("7-10th_grade" | "11-12th_grade" | "college")
Faculty Subtype  = ("regular" | "coordinator" | "dean")

Department       = {[A-Z, a-z, " ", "&", "-"]}
                   Example = "College of Engineering" | "Information Technology Department"

ID Number        = {[A-Z, a-z, 0-9, "-"]}
                   Example = "24-12345"

Password Hash    = {[A-Z, a-z, 0-9, "$", ".", "/"]}
                   (bcrypt hash, 10 salt rounds — never stored in plaintext)

Created At       = DateTime
Updated At       = DateTime
```

---

## 2. Facility

```
Facility Information = Facility ID + Facility Name + Facility Type +
                       Capacity + Is Available + Created At

Facility ID    = UUID

Facility Name  = {[A-Z, a-z, " ", "/", "-"]}
                 Unique across all facility records.
                 Example = "Sports Palace" | "AVR / E-Library" | "Dance Studio"

Facility Type  = ("sports" | "events" | "academic")

Capacity       = Int
                 Range: 0 ≤ Capacity ≤ 9999
                 Example = 3000 (Sports Palace) | 100 (AVR)

Is Available   = Boolean
                 true  → facility is selectable in the reservation form
                 false → facility is deactivated; cannot be reserved

Created At     = DateTime
```

**Permitted Facility Records (UNC):**

| Facility Name | Type | Capacity |
|---|---|---|
| Sports Palace | sports | 3,000 |
| Covered Court A | sports | 500 |
| Covered Court B | sports | 500 |
| Student Pavilion | sports | 200 |
| Chapel | events | 300 |
| Social Hall | events | 250 |
| AVR / E-Library | academic | 100 |
| AVR-EA | academic | 80 |
| Dance Studio | academic | 40 |

---

## 3. Reservation

```
Reservation Information = Reservation ID + Purpose + Activity Type +
                          Status + Expected Attendees + Suspend Classes +
                          Time Start + Time End + User ID + Facility ID +
                          Created At + Updated At

Reservation ID     = UUID

Purpose            = {[A-Z, a-z, 0-9, " ", ",", ".", ":", "-", "'"]}
                     (Free text — event name and description)
                     Example = "Annual Science Fair 2026"

Activity Type      = ("student" | "university" | "guest")
                     student    → filed by a student organization
                     university → filed by a university office/faculty
                     guest      → filed by an external / off-campus client

Status             = ("pending" | "approved" | "rejected" | "confirmed" |
                      "completed" | "expired" | "cancelled")
                     pending   → submitted, awaiting approval chain completion
                     approved  → all workflow stages passed; fully approved
                     rejected  → rejected at any workflow stage
                     confirmed → approved AND payment confirmed (guest only)
                     completed → event has concluded
                     expired   → payment deadline passed without payment
                     cancelled → cancelled by user or admin

Expected Attendees = Int
                     Range: 1 ≤ Expected Attendees ≤ Facility.Capacity
                     Example = 150

Suspend Classes    = Boolean
                     true  → event requires suspension of regular classes
                     false → classes continue normally during the event

Time Start         = DateTime
                     Must satisfy: Time Start ≥ today + 5 days (lead time rule)
                     Example = "2026-06-01T08:00:00.000Z"

Time End           = DateTime
                     Must satisfy: Time End > Time Start
                     Example = "2026-06-01T17:00:00.000Z"

User ID            = UUID  (→ references User.id)
Facility ID        = UUID  (→ references Facility.id)

Created At         = DateTime
Updated At         = DateTime
```

---

## 4. Workflow Stage

```
Workflow Stage Information = Stage ID + Stage Order + Stage Name +
                             Role Type + Stage Status + [Comments] +
                             [Approved At] + Reservation ID

Stage ID       = UUID

Stage Order    = Int
                 Range: 1 ≤ Stage Order ≤ N (total stages in the chain)
                 Example = 1 (first stage) | 3 (third stage)

Stage Name     = {[A-Z, a-z, " ", "/", "-"]}
                 Example = "Student Activities Coordinator" |
                            "Venue Coordinator" | "Final Administrator"

Role Type      = ("initial-faculty" | "venue-coordinator" | "vp-admin" | "final-admin" | "accountant" | "final-admin-final")
                 initial-faculty  → any faculty member (SAC, dean, department head)
                 venue-coordinator → staff with subtype 'venue_coordinator'
                 vp-admin         → admin with subtype 'vp_administration'
                 final-admin      → GBMO admin (subtype 'gbmo') for internal, or initial guest check
                 accountant       → staff with subtype 'accountant' for guest payment verification
                 final-admin-final→ GBMO admin (subtype 'gbmo') for guest final confirmation

Stage Status   = ("waiting" | "pending" | "approved" | "rejected")
                 waiting  → upstream stage not yet approved; this stage is locked
                 pending  → this is the currently active stage awaiting action
                 approved → approver accepted this stage; next stage activated
                 rejected → approver rejected; entire reservation is terminated

Comments       = {[A-Z, a-z, 0-9, " ", ".", ",", "!", "?", "-", "'"]}
                 (Optional approval notes OR mandatory rejection reason)

Approved At    = DateTime
                 Timestamp recorded when the stage is approved OR rejected.
                 Null if status is 'waiting' or 'pending'.

Reservation ID = UUID  (→ references Reservation.id)
```

**Stage Sequence Rule:**
```
Approval Chain = {Initial Faculty Stage(s)} +
                 Venue Coordinator Stage +
                 Final Administrator Stage

Guest Chain    = Initial Faculty (SAC) +
                 Venue Coordinator +
                 Final Administrator (Initial) +
                 Accountant (Payment) +
                 Final Administrator (Final)

Minimum Chain = 2 stages (Venue Coordinator + Final Administrator)
Maximum Chain ≈ 6 stages (based on routing rules, or exactly 5 for Guests)
```

---

## 5. Equipment

```
Equipment Information = Equipment ID + Equipment Name + Category +
                        Total Quantity + Available Quantity + Condition +
                        [Location] + Rental Fee + [Notes] +
                        Created At + Updated At

Equipment ID       = UUID

Equipment Name     = {[A-Z, a-z, 0-9, " ", "-", "/"]}
                     Unique across all equipment records.
                     Example = "Microphone (Wireless)" | "Monobloc Chair" | "Extension Cord"

Category           = ("audio_visual" | "furniture" | "sports" |
                      "technical" | "electrical" | "other")
                     Displayed labels:
                     audio_visual → "Audio-Visual"
                     furniture    → "Furniture"
                     sports       → "Sports"
                     technical    → "Technical"
                     electrical   → "Electrical"
                     other        → "Other"

Total Quantity     = Int
                     Range: Total Quantity ≥ 1
                     Represents the total stock of this item owned by GBMO.

Available Quantity = Int
                     Range: 0 ≤ Available Quantity ≤ Total Quantity
                     Decremented upon final-stage approval of a reservation.
                     Incremented upon equipment return or reservation cancellation.

Condition          = ("good" | "fair" | "damaged_under_maintenance" | "out_of_service")
                     good                    → fully functional, ready for use
                     fair                    → functional with minor wear
                     damaged_under_maintenance → temporarily unavailable
                     out_of_service          → permanently retired from service

Location           = {[A-Z, a-z, 0-9, " ", ",", "-"]}
                     (Optional storage location description)
                     Example = "GBMO Storage Room B"

Rental Fee         = Float
                     Range: Rental Fee ≥ 0.00 (0.00 = no charge)
                     Unit: Philippine Peso (PHP) per item per reservation
                     Example = 500.00

Notes              = {[A-Z, a-z, 0-9, " ", ".", ",", "-"]}
                     (Optional admin notes about the equipment item)

Created At         = DateTime
Updated At         = DateTime
```

---

## 6. Equipment Request

```
Equipment Request Information = Request ID + Reservation ID + Equipment ID +
                                Quantity Requested + [Quantity Approved] +
                                [Special Instructions] + Request Status +
                                [Staff Note] + [Prepared By] +
                                [Returned At] + Created At + Updated At

Request ID            = UUID

Reservation ID        = UUID  (→ references Reservation.id; cascades on delete)
Equipment ID          = UUID  (→ references Equipment.id)

Quantity Requested    = Int
                        Range: 1 ≤ Quantity Requested ≤ Equipment.Available Quantity
                        (Validated at form submission; excess quantity is rejected)

Quantity Approved     = Int
                        Range: 0 ≤ Quantity Approved ≤ Quantity Requested
                        Set by staff during equipment preparation; may be less than
                        Quantity Requested if stock changes between submission and event.

Special Instructions  = {[A-Z, a-z, 0-9, " ", ".", ",", "-", "'"]}
                        (Optional setup instructions from the requester)
                        Example = "Arrange 50 chairs in a semicircle facing the stage"

Request Status        = ("pending" | "prepared" | "issued" |
                         "returned_good" | "returned_damaged")
                        pending          → submitted, awaiting staff preparation
                        prepared         → staff has gathered/set up the items
                        issued           → items physically handed over to the requester
                        returned_good    → items returned in original condition
                        returned_damaged → items returned with damage noted

Staff Note            = {[A-Z, a-z, 0-9, " ", ".", ",", "-"]}
                        (Optional note from staff, e.g., "Item unavailable, substitute used")

Prepared By           = Email Address
                        (Email of the staff member who changed status to 'prepared')

Returned At           = DateTime
                        Timestamp recorded when equipment return status is logged.
                        Null if status is 'pending', 'prepared', or 'issued'.

Created At            = DateTime
Updated At            = DateTime
```

---

## 7. Blocked Date

```
Blocked Date Information = Block ID + Facility ID + Date Start +
                           Date End + Reason + Blocked By + Created At

Block ID     = UUID

Facility ID  = UUID  (→ references Facility.id)

Date Start   = DateTime
               Must satisfy: Date Start ≤ Date End

Date End     = DateTime
               Must satisfy: Date End ≥ Date Start
               Block is considered "active" when Date End ≥ today.
               Block is considered "expired" when Date End < today.

Reason       = {[A-Z, a-z, 0-9, " ", ".", ",", "-", "'"]}
               Mandatory free-text description of the block reason.
               Example = "Scheduled annual maintenance" | "University Foundation Day"

Blocked By   = Email Address
               (Email of the GBMO admin who created the block, from JWT token)
               Example = "admin@gbmo.unc.edu.ph"

Created At   = DateTime
```

---

## 8. Payment

```
Payment Information = Payment ID + Reservation ID + Amount Due +
                      Amount Paid + Payment Status + [Payment Method] +
                      [Payment Date] + [OR Number] + [Receipt Photo URL] +
                      [Payment Deadline] + [Verified By] + [Verified At] +
                      [Rejection Reason] + [Notes] + Created At + Updated At

Payment ID          = UUID

Reservation ID      = UUID  (→ references Reservation.id)

Amount Due          = Float
                      Range: Amount Due ≥ 0.00
                      Auto-calculated from sum of (Equipment.Rental Fee × Quantity Requested)
                      for all equipment linked to the reservation.
                      Unit: PHP

Amount Paid         = Float
                      Range: 0.00 ≤ Amount Paid ≤ Amount Due
                      Set when payment evidence is submitted and verified.

Payment Status      = ("unpaid" | "paid" | "overdue" | "verified" | "rejected")
                      unpaid   → payment not yet submitted
                      paid     → payment evidence submitted or full amount recorded, awaiting verification
                      overdue  → Payment Deadline has passed without payment
                      verified → GBMO/Accountant staff has confirmed payment is valid
                      rejected → GBMO/Accountant staff rejected the payment evidence

Payment Method      = ("cash" | "bank_transfer" | "gcash" | "check")
                      (Method used for the transaction, particularly relevant for manual recording)

Payment Date        = DateTime
                      Date and time when the payment was made / OR issued.

OR Number           = {[A-Z, a-z, 0-9, "-"]}
                      Official Receipt Number issued by the UNC cashier.
                      Example = "OR-2026-00451"

Receipt Photo URL   = {[A-Z, a-z, 0-9, "/", ".", "-", "_", ":", "?"]}
                      URL or file path of the uploaded receipt photograph.
                      Example = "/uploads/receipts/or_00451.jpg"

Payment Deadline    = DateTime
                      Auto-set after reservation approval:
                      Internal events: Approval Date + 72 hours
                      Guest events:    Approval Date + 48 hours

Verified By         = {[A-Z, a-z, " ", "."]}
                      Name of the GBMO/accountant staff who verified the payment.

Verified At         = DateTime
                      Timestamp when verification was recorded.

Rejection Reason    = {[A-Z, a-z, 0-9, " ", ".", ",", "-"]}
                      Reason provided by staff when payment evidence is rejected.
                      Example = "OR number does not match cashier records"

Notes               = {[A-Z, a-z, 0-9, " ", ".", ",", "-"]}
                      (Optional internal notes from GBMO staff)

Created At          = DateTime
Updated At          = DateTime
```

---

## 9. Reservation Personnel

```
Reservation Personnel Information = Personnel ID + Reservation ID + Role

Personnel ID   = UUID

Reservation ID = UUID  (→ references Reservation.id; cascades on delete)

Role           = ("janitorial" | "security" | "electrician" |
                  "sound_operator" | "generator_operator" | "ict_technician" |
                  "technical" | "venue_coordinator")
                 Displayed labels:
                 janitorial         → "Janitorial Staff"
                 security           → "Security Staff"
                 electrician        → "Electrician"
                 sound_operator     → "Sound System Operator"
                 generator_operator → "Generator Set Operator"
                 ict_technician     → "ICT Technician"
                 technical          → "Technical Staff"
                 venue_coordinator  → "Venue Coordinator"
```

---

## 10. Notification

```
Notification Information = Notification ID + Notification Type + Title +
                           Message + Is Read + Created At +
                           User ID + [Reservation ID]

Notification ID   = UUID

Notification Type = ("approval" | "rejection" | "pending" |
                     "submission" | "payment" | "equipment" |
                     "payment_reminder" | "personnel")
                    approval         → a workflow stage or full reservation was approved
                    rejection        → a workflow stage or payment was rejected
                    pending          → a stage is now awaiting the recipient's review
                    submission       → confirmation sent to requester upon form submission
                    payment          → payment-related update (due, verified, etc.)
                    equipment        → equipment status change notification
                    payment_reminder → automated reminder before payment deadline
                    personnel        → staff assignment notification for an event

Title             = {[A-Z, a-z, 0-9, " ", "!", "✅", "🎉", "📋"]}
                    Example = "Request Fully Approved! 🎉" |
                              "Request Submitted ✅" |
                              "New Request Needs Your Review"

Message           = {[A-Z, a-z, 0-9, " ", ".", ",", "\"", "-", "'"]}
                    Full notification body text shown to the recipient.

Is Read           = Boolean
                    false → unread (shown in Notification Center)
                    true  → marked as read by the recipient

Created At        = DateTime

User ID           = UUID  (→ references User.id — notification recipient)

Reservation ID    = UUID  (→ references Reservation.id; optional link)
```

---

## 11. Audit Log

```
Audit Log Information = Log ID + Action + Entity Type + Entity ID +
                        [Old Value] + [New Value] + Performed By +
                        Created At + User ID

Log ID         = UUID

Action         = {[A-Z, "_"]}
                 A descriptive constant string identifying the type of change.
                 Examples:
                 "PAYMENT_VERIFIED"         → payment confirmed by staff
                 "PAYMENT_REJECTED"         → payment evidence rejected
                 "EQUIPMENT_STOCK_UPDATED"  → inventory count changed
                 "EQUIPMENT_PREPARED"       → equipment status set to prepared
                 "EQUIPMENT_RETURNED_GOOD"  → equipment returned undamaged
                 "EQUIPMENT_RETURNED_DAMAGED" → equipment returned with damage

Entity Type    = ("Payment" | "Equipment" | "EquipmentRequest" | "Reservation")
                 Identifies the database model that was changed.

Entity ID      = UUID
                 The primary key of the specific record that was modified.

Old Value      = JSON String
                 A JSON snapshot of the entity's state BEFORE the change.
                 Example = '{"paymentStatus":"unpaid","amountPaid":0}'

New Value      = JSON String
                 A JSON snapshot of the entity's state AFTER the change.
                 Example = '{"paymentStatus":"verified","amountPaid":1500.00}'

Performed By   = Email Address
                 Email of the authenticated user who triggered the action (from JWT).

Created At     = DateTime
                 Immutable timestamp of the logged event.

User ID        = UUID  (→ references User.id)
```

---

## 12. Compound Data Elements

```
Email Address    = Local Part + "@" + Domain + "." + TLD
                   Local Part = {[A-Z, a-z, 0-9, ".", "_", "-"]}
                   Domain     = {[A-Z, a-z, 0-9, "-"]}
                   TLD        = {[A-Z, a-z]}
                   Max Length = 254 characters
                   Example    = "student@unc.edu.ph"

UUID             = 8hex + "-" + 4hex + "-" + 4hex + "-" + 4hex + "-" + 12hex
                   hex = [0-9, a-f]
                   Example = "3f2504e0-4f89-11d3-9a0c-0305e82c3301"
                   Generated by: @default(uuid()) in Prisma

DateTime         = YYYY + "-" + MM + "-" + DD + "T" + HH + ":" + MM + ":" + SS + "." + mmm + "Z"
                   YYYY = [0-9][0-9][0-9][0-9]  (4-digit year)
                   MM   = [0-1][0-9]             (01–12)
                   DD   = [0-3][0-9]             (01–31)
                   HH   = [0-2][0-9]             (00–23)
                   MM   = [0-5][0-9]             (00–59)
                   SS   = [0-5][0-9]             (00–59)
                   mmm  = [0-9][0-9][0-9]        (milliseconds)
                   Z    = UTC timezone indicator
                   Example = "2026-06-01T08:00:00.000Z"

JSON String      = Valid JSON-encoded representation of a data object
                   Stored as a plain String in the database.
                   Example = '{"status":"pending","available":10}'
```

---

## 13. Entity Relationship Summary

```
F.R.E.A.S. System =
  {User} +
  {Facility} +
  {Reservation} +
  {WorkflowStage} +
  {Equipment} +
  {EquipmentRequest} +
  {BlockedDate} +
  {Payment} +
  {ReservationPersonnel} +
  {Notification} +
  {AuditLog}

Reservation = User.id (1→many) + Facility.id (1→many)

WorkflowStage    = Reservation.id (1→many)
EquipmentRequest = Reservation.id (1→many) + Equipment.id (1→many)
Payment          = Reservation.id (1→many)
Notification     = User.id (1→many) + [Reservation.id (1→many)]
ReservationPersonnel = Reservation.id (1→many)
BlockedDate      = Facility.id (1→many)
AuditLog         = User.id (1→many)
```

---

## 14. Status Value Reference Table

| Entity | Field | Permitted Values |
|---|---|---|
| `User` | `role` | `student`, `faculty`, `staff`, `admin`, `guest` |
| `Facility` | `type` | `sports`, `events`, `academic` |
| `Reservation` | `activityType` | `student`, `university`, `guest` |
| `Reservation` | `status` | `pending`, `approved`, `rejected`, `confirmed`, `completed`, `expired`, `cancelled` |
| `WorkflowStage` | `roleType` | `initial-faculty`, `venue-coordinator`, `vp-admin`, `final-admin`, `accountant`, `final-admin-final` |
| `WorkflowStage` | `status` | `waiting`, `pending`, `approved`, `rejected` |
| `Equipment` | `category` | `audio_visual`, `furniture`, `sports`, `technical`, `electrical`, `other` |
| `Equipment` | `condition` | `good`, `fair`, `damaged_under_maintenance`, `out_of_service` |
| `EquipmentRequest` | `status` | `pending`, `prepared`, `issued`, `returned_good`, `returned_damaged` |
| `Payment` | `paymentStatus` | `unpaid`, `paid`, `overdue`, `verified`, `rejected` |
| `Notification` | `type` | `approval`, `rejection`, `pending`, `submission`, `payment`, `equipment`, `payment_reminder`, `personnel` |
