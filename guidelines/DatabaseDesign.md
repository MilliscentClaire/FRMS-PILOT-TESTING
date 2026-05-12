# Database Design
## F.R.E.A.S. — Facility Reservation and Event Approval System
### University of Nueva Caceres (UNC)

**Document Version:** 1.0  
**Database:** PostgreSQL (Neon) via Prisma ORM  
**Notation:** Crow's Foot (Physical Data Model) + 3NF Relational Schema  
**Date:** May 2026

---

## Part 1 — Relational Data Model (3NF)

### Normalization Justification

The F.R.E.A.S. schema satisfies all three normal forms:

| Normal Form | Requirement | Status |
|---|---|---|
| **1NF** | All attributes are atomic; no repeating groups | ✅ All fields hold single, indivisible values. Personnel roles stored as separate rows in `ReservationPersonnel`, not as comma-separated lists. |
| **2NF** | No partial dependencies (all non-key attributes fully depend on the whole primary key) | ✅ Every table uses a single-column UUID primary key, eliminating any possibility of partial dependency. |
| **3NF** | No transitive dependencies (non-key attributes depend only on the primary key, not on other non-key attributes) | ✅ Facility data is not repeated in `Reservation`; it is referenced via `facilityId` FK. User data is not repeated in `AuditLog`; referenced via `userId` FK. Equipment details are not repeated in `EquipmentRequest`; referenced via `equipmentId` FK. |

---

### 3NF Relational Schema

```
USER (userId PK, email UQ, name, role, subtype, department, idNumber,
      passwordHash, createdAt, updatedAt)

FACILITY (facilityId PK, name UQ, type, capacity, isAvailable, createdAt)

RESERVATION (reservationId PK, purpose, activityType, status,
             expectedAttendees, suspendClasses, timeStart, timeEnd,
             createdAt, updatedAt,
             userId FK → USER.userId,
             facilityId FK → FACILITY.facilityId)

WORKFLOW_STAGE (stageId PK, stageOrder, stageName, roleType, status,
                comments, approvedAt,
                reservationId FK → RESERVATION.reservationId)

EQUIPMENT (equipmentId PK, name UQ, category, quantity, available,
           condition, location, rentalFee, notes, createdAt, updatedAt)

EQUIPMENT_REQUEST (requestId PK, quantityRequested, quantityApproved,
                   specialInstructions, status, staffNote, preparedBy,
                   returnedAt, createdAt, updatedAt,
                   reservationId FK → RESERVATION.reservationId,
                   equipmentId FK → EQUIPMENT.equipmentId)

BLOCKED_DATE (blockId PK, dateStart, dateEnd, reason, blockedBy, createdAt,
              facilityId FK → FACILITY.facilityId)

PAYMENT (paymentId PK, amountDue, amountPaid, paymentStatus, paymentMethod,
         paymentDate, orNumber, receiptPhotoUrl, paymentDeadline,
         verifiedBy, verifiedAt, rejectionReason, notes,
         createdAt, updatedAt,
         reservationId FK → RESERVATION.reservationId)

RESERVATION_PERSONNEL (personnelId PK, role,
                        reservationId FK → RESERVATION.reservationId)

NOTIFICATION (notificationId PK, type, title, message, read, createdAt,
              userId FK → USER.userId,
              reservationId FK → RESERVATION.reservationId)

AUDIT_LOG (logId PK, action, entityType, entityId, oldValue, newValue,
           performedBy, createdAt,
           userId FK → USER.userId)
```

---

## Part 2 — Physical Data Model (Crow's Foot Notation)

```mermaid
erDiagram

    USER {
        uuid   userId        PK
        string email         UK
        string name
        string role
        string subtype
        string department
        string idNumber
        string passwordHash
        datetime createdAt
        datetime updatedAt
    }

    FACILITY {
        uuid    facilityId   PK
        string  name         UK
        string  type
        int     capacity
        boolean isAvailable
        datetime createdAt
    }

    RESERVATION {
        uuid     reservationId  PK
        string   purpose
        string   activityType
        string   status
        int      expectedAttendees
        boolean  suspendClasses
        datetime timeStart
        datetime timeEnd
        datetime createdAt
        datetime updatedAt
        uuid     userId         FK
        uuid     facilityId     FK
    }

    WORKFLOW_STAGE {
        uuid     stageId        PK
        int      stageOrder
        string   stageName
        string   roleType
        string   status
        string   comments
        datetime approvedAt
        uuid     reservationId  FK
    }

    EQUIPMENT {
        uuid     equipmentId    PK
        string   name           UK
        string   category
        int      quantity
        int      available
        string   condition
        string   location
        float    rentalFee
        string   notes
        datetime createdAt
        datetime updatedAt
    }

    EQUIPMENT_REQUEST {
        uuid     requestId            PK
        int      quantityRequested
        int      quantityApproved
        string   specialInstructions
        string   status
        string   staffNote
        string   preparedBy
        datetime returnedAt
        datetime createdAt
        datetime updatedAt
        uuid     reservationId        FK
        uuid     equipmentId          FK
    }

    BLOCKED_DATE {
        uuid     blockId      PK
        datetime dateStart
        datetime dateEnd
        string   reason
        string   blockedBy
        datetime createdAt
        uuid     facilityId   FK
    }

    PAYMENT {
        uuid     paymentId        PK
        float    amountDue
        float    amountPaid
        string   paymentStatus
        string   paymentMethod
        datetime paymentDate
        string   orNumber
        string   receiptPhotoUrl
        datetime paymentDeadline
        string   verifiedBy
        datetime verifiedAt
        string   rejectionReason
        string   notes
        datetime createdAt
        datetime updatedAt
        uuid     reservationId    FK
    }

    RESERVATION_PERSONNEL {
        uuid   personnelId    PK
        string role
        uuid   reservationId  FK
    }

    NOTIFICATION {
        uuid     notificationId  PK
        string   type
        string   title
        string   message
        boolean  read
        datetime createdAt
        uuid     userId          FK
        uuid     reservationId   FK
    }

    AUDIT_LOG {
        uuid     logId        PK
        string   action
        string   entityType
        string   entityId
        string   oldValue
        string   newValue
        string   performedBy
        datetime createdAt
        uuid     userId       FK
    }

    %% ─────────────────────────────────────────────
    %% RELATIONSHIPS (Crow's Foot)
    %% ─────────────────────────────────────────────

    USER ||--o{ RESERVATION          : "submits"
    USER ||--o{ NOTIFICATION         : "receives"
    USER ||--o{ AUDIT_LOG            : "performs"

    FACILITY ||--o{ RESERVATION      : "hosts"
    FACILITY ||--o{ BLOCKED_DATE     : "has"

    RESERVATION ||--o{ WORKFLOW_STAGE      : "has"
    RESERVATION ||--o{ EQUIPMENT_REQUEST   : "requests"
    RESERVATION ||--o{ PAYMENT             : "generates"
    RESERVATION ||--o{ RESERVATION_PERSONNEL : "requires"
    RESERVATION ||--o{ NOTIFICATION        : "triggers"

    EQUIPMENT ||--o{ EQUIPMENT_REQUEST : "is requested via"
```

---

## Part 3 — Relationship Table (Crow's Foot Summary)

| Parent Table | Child Table | Cardinality | Relationship Description |
|---|---|---|---|
| `USER` | `RESERVATION` | One-to-Many `\|\|--o{` | A user may submit zero or many reservations; each reservation belongs to exactly one user |
| `USER` | `NOTIFICATION` | One-to-Many `\|\|--o{` | A user receives zero or many notifications; each notification targets exactly one user |
| `USER` | `AUDIT_LOG` | One-to-Many `\|\|--o{` | A user performs zero or many audited actions; each log entry belongs to exactly one user |
| `FACILITY` | `RESERVATION` | One-to-Many `\|\|--o{` | A facility may have zero or many reservations; each reservation is for exactly one facility |
| `FACILITY` | `BLOCKED_DATE` | One-to-Many `\|\|--o{` | A facility may have zero or many date blocks; each block applies to exactly one facility |
| `RESERVATION` | `WORKFLOW_STAGE` | One-to-Many `\|\|--o{` | A reservation has one or many workflow stages; each stage belongs to exactly one reservation |
| `RESERVATION` | `EQUIPMENT_REQUEST` | One-to-Many `\|\|--o{` | A reservation may have zero or many equipment requests; each request belongs to exactly one reservation |
| `RESERVATION` | `PAYMENT` | One-to-Many `\|\|--o{` | A reservation may generate zero or many payment records; each payment is linked to exactly one reservation |
| `RESERVATION` | `RESERVATION_PERSONNEL` | One-to-Many `\|\|--o{` | A reservation may require zero or many personnel roles; each personnel record belongs to exactly one reservation |
| `RESERVATION` | `NOTIFICATION` | One-to-Many `\|\|--o{` | A reservation may trigger zero or many notifications; each notification optionally links to one reservation |
| `EQUIPMENT` | `EQUIPMENT_REQUEST` | One-to-Many `\|\|--o{` | A piece of equipment may appear in zero or many requests; each request line is for exactly one equipment item |

---

## Part 4 — Table Specifications

### USER
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `userId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `email` | `VARCHAR(254)` | UNIQUE, NOT NULL | Login identifier; must be a valid email format |
| `name` | `VARCHAR(255)` | NOT NULL | Full name of the user |
| `role` | `VARCHAR(20)` | NOT NULL | One of: `student`, `faculty`, `staff`, `admin`, `guest` |
| `subtype` | `VARCHAR(50)` | NULLABLE | Role-specific position (e.g., `gbmo`, `venue_coordinator`) |
| `department` | `VARCHAR(150)` | NULLABLE | Academic or administrative department |
| `idNumber` | `VARCHAR(30)` | NULLABLE | Student or faculty ID number |
| `passwordHash` | `VARCHAR(255)` | NOT NULL | bcrypt hash of the user's password (10 salt rounds) |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Record creation timestamp |
| `updatedAt` | `TIMESTAMP` | NOT NULL, AUTO-UPDATE | Last modification timestamp |

---

### FACILITY
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `facilityId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `name` | `VARCHAR(150)` | UNIQUE, NOT NULL | Official name of the venue |
| `type` | `VARCHAR(20)` | NOT NULL | One of: `sports`, `events`, `academic` |
| `capacity` | `INT` | NOT NULL, DEFAULT 0 | Maximum number of occupants |
| `isAvailable` | `BOOLEAN` | NOT NULL, DEFAULT TRUE | FALSE = facility is deactivated and cannot be reserved |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Record creation timestamp |

---

### RESERVATION
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `reservationId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `purpose` | `TEXT` | NOT NULL | Event name / description |
| `activityType` | `VARCHAR(20)` | NOT NULL | One of: `student`, `university`, `guest` |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `pending` | Lifecycle state of the reservation |
| `expectedAttendees` | `INT` | NOT NULL, DEFAULT 0 | Estimated number of event participants |
| `suspendClasses` | `BOOLEAN` | NOT NULL, DEFAULT FALSE | Whether the event requires class suspension |
| `timeStart` | `TIMESTAMP` | NOT NULL | Event start date and time |
| `timeEnd` | `TIMESTAMP` | NOT NULL | Event end date and time |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Record creation timestamp |
| `updatedAt` | `TIMESTAMP` | NOT NULL, AUTO-UPDATE | Last modification timestamp |
| `userId` | `UUID` | FK → USER.userId, NOT NULL | Submitting user |
| `facilityId` | `UUID` | FK → FACILITY.facilityId, NOT NULL | Reserved venue |

---

### WORKFLOW_STAGE
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `stageId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `stageOrder` | `INT` | NOT NULL | Sequential position in the approval chain (1-indexed) |
| `stageName` | `VARCHAR(100)` | NOT NULL | Human-readable approver role label |
| `roleType` | `VARCHAR(30)` | NOT NULL | One of: `initial-faculty`, `venue-coordinator`, `vp-admin`, `final-admin`, `accountant`, `final-admin-final` |
| `status` | `VARCHAR(20)` | NOT NULL, DEFAULT `waiting` | One of: `waiting`, `pending`, `approved`, `rejected` |
| `comments` | `TEXT` | NULLABLE | Approver notes (optional) or rejection reason (required on reject) |
| `approvedAt` | `TIMESTAMP` | NULLABLE | Timestamp of approve or reject action; NULL if not yet acted upon |
| `reservationId` | `UUID` | FK → RESERVATION.reservationId, NOT NULL | Parent reservation |

---

### EQUIPMENT
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `equipmentId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `name` | `VARCHAR(150)` | UNIQUE, NOT NULL | Descriptive item name |
| `category` | `VARCHAR(30)` | NOT NULL | One of: `audio_visual`, `furniture`, `sports`, `technical`, `electrical`, `other` |
| `quantity` | `INT` | NOT NULL, DEFAULT 1 | Total stock owned by GBMO |
| `available` | `INT` | NOT NULL, DEFAULT 1 | Currently available units (total minus reserved) |
| `condition` | `VARCHAR(40)` | NOT NULL, DEFAULT `good` | One of: `good`, `fair`, `damaged_under_maintenance`, `out_of_service` |
| `location` | `VARCHAR(150)` | NULLABLE | Physical storage location |
| `rentalFee` | `DECIMAL(10,2)` | NOT NULL, DEFAULT 0.00 | Rental cost per item per reservation (PHP) |
| `notes` | `TEXT` | NULLABLE | Admin notes about the item |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Record creation timestamp |
| `updatedAt` | `TIMESTAMP` | NOT NULL, AUTO-UPDATE | Last modification timestamp |

---

### EQUIPMENT_REQUEST
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `requestId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `quantityRequested` | `INT` | NOT NULL | Number of units requested by the user |
| `quantityApproved` | `INT` | NULLABLE | Staff-validated quantity (may differ from requested) |
| `specialInstructions` | `TEXT` | NULLABLE | Setup instructions from the requester |
| `status` | `VARCHAR(30)` | NOT NULL, DEFAULT `pending` | One of: `pending`, `prepared`, `issued`, `returned_good`, `returned_damaged` |
| `staffNote` | `TEXT` | NULLABLE | Staff note (e.g., substitute used) |
| `preparedBy` | `VARCHAR(254)` | NULLABLE | Email of staff who prepared the equipment |
| `returnedAt` | `TIMESTAMP` | NULLABLE | Timestamp of equipment return |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Record creation timestamp |
| `updatedAt` | `TIMESTAMP` | NOT NULL, AUTO-UPDATE | Last modification timestamp |
| `reservationId` | `UUID` | FK → RESERVATION.reservationId, ON DELETE CASCADE | Parent reservation |
| `equipmentId` | `UUID` | FK → EQUIPMENT.equipmentId, NOT NULL | Referenced equipment item |

---

### BLOCKED_DATE
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `blockId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `dateStart` | `TIMESTAMP` | NOT NULL | Start of the blocked date range |
| `dateEnd` | `TIMESTAMP` | NOT NULL | End of the blocked date range (must be ≥ dateStart) |
| `reason` | `TEXT` | NOT NULL | Mandatory description of the block reason |
| `blockedBy` | `VARCHAR(254)` | NOT NULL | Email of the admin who created the block |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Record creation timestamp |
| `facilityId` | `UUID` | FK → FACILITY.facilityId, NOT NULL | Affected facility |

---

### PAYMENT
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `paymentId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `amountDue` | `DECIMAL(10,2)` | NOT NULL, DEFAULT 0.00 | Auto-calculated total (PHP) |
| `amountPaid` | `DECIMAL(10,2)` | NOT NULL, DEFAULT 0.00 | Amount confirmed as paid (PHP) |
| `paymentStatus` | `VARCHAR(20)` | NOT NULL, DEFAULT `unpaid` | One of: `unpaid`, `paid`, `overdue`, `verified`, `rejected` |
| `paymentMethod` | `VARCHAR(20)` | NULLABLE | One of: `cash`, `bank_transfer`, `gcash`, `check` |
| `paymentDate` | `TIMESTAMP` | NULLABLE | Date and time payment was made at cashier |
| `orNumber` | `VARCHAR(50)` | NULLABLE | Official Receipt number from the UNC cashier |
| `receiptPhotoUrl` | `TEXT` | NULLABLE | URL/path of uploaded receipt photograph |
| `paymentDeadline` | `TIMESTAMP` | NULLABLE | Auto-set deadline (approval + 48h for guests, + 72h for internal) |
| `verifiedBy` | `VARCHAR(150)` | NULLABLE | Name of GBMO/accountant staff who verified payment |
| `verifiedAt` | `TIMESTAMP` | NULLABLE | Timestamp of verification action |
| `rejectionReason` | `TEXT` | NULLABLE | Staff reason if payment evidence is rejected |
| `notes` | `TEXT` | NULLABLE | Internal GBMO notes |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Record creation timestamp |
| `updatedAt` | `TIMESTAMP` | NOT NULL, AUTO-UPDATE | Last modification timestamp |
| `reservationId` | `UUID` | FK → RESERVATION.reservationId, NOT NULL | Parent reservation |

---

### RESERVATION_PERSONNEL
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `personnelId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `role` | `VARCHAR(50)` | NOT NULL | One of: `janitorial`, `security`, `electrician`, `sound_operator`, `generator_operator`, `ict_technician`, `technical`, `venue_coordinator` |
| `reservationId` | `UUID` | FK → RESERVATION.reservationId, ON DELETE CASCADE | Parent reservation |

---

### NOTIFICATION
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `notificationId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `type` | `VARCHAR(30)` | NOT NULL | One of: `approval`, `rejection`, `pending`, `submission`, `payment`, `equipment`, `payment_reminder`, `personnel` |
| `title` | `VARCHAR(150)` | NOT NULL | Short notification heading |
| `message` | `TEXT` | NOT NULL | Full notification body text |
| `read` | `BOOLEAN` | NOT NULL, DEFAULT FALSE | Whether the recipient has viewed the notification |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Record creation timestamp |
| `userId` | `UUID` | FK → USER.userId, NOT NULL | Notification recipient |
| `reservationId` | `UUID` | FK → RESERVATION.reservationId, NULLABLE | Optional link to the related reservation |

---

### AUDIT_LOG
| Column | Data Type | Constraint | Description |
|---|---|---|---|
| `logId` | `UUID` | PK, NOT NULL | System-generated primary key |
| `action` | `VARCHAR(100)` | NOT NULL | Action constant (e.g., `PAYMENT_VERIFIED`, `EQUIPMENT_RETURNED_DAMAGED`) |
| `entityType` | `VARCHAR(50)` | NOT NULL | Database model affected (e.g., `Payment`, `Equipment`, `EquipmentRequest`) |
| `entityId` | `UUID` | NOT NULL | Primary key of the specific record that was changed |
| `oldValue` | `TEXT` | NULLABLE | JSON snapshot of the entity's state BEFORE the change |
| `newValue` | `TEXT` | NULLABLE | JSON snapshot of the entity's state AFTER the change |
| `performedBy` | `VARCHAR(254)` | NOT NULL | Email of the authenticated user who performed the action |
| `createdAt` | `TIMESTAMP` | NOT NULL, DEFAULT NOW() | Immutable timestamp of the logged event |
| `userId` | `UUID` | FK → USER.userId, NOT NULL | Linked user record |

---

## Part 5 — Cascade and Deletion Rules

| Table | ON DELETE Behavior | Justification |
|---|---|---|
| `RESERVATION` | Restricts deletion if `WORKFLOW_STAGE`, `PAYMENT`, or `NOTIFICATION` records exist | Preserves approval history and payment audit trail |
| `EQUIPMENT_REQUEST` | CASCADE from `RESERVATION` | Equipment requests are meaningless without their parent reservation |
| `RESERVATION_PERSONNEL` | CASCADE from `RESERVATION` | Personnel assignments are meaningless without their parent reservation |
| `NOTIFICATION` | CASCADE from `USER` | Notifications are private to a user; deleted when the user account is removed |
| `AUDIT_LOG` | Retained even if `USER` is soft-deleted | Audit logs must be immutable for compliance |
| `BLOCKED_DATE` | SET NULL or RESTRICT from `FACILITY` | Blocked date history should be preserved for audit purposes |

---

## Part 6 — Key Integrity Rules

```
PRIMARY KEYS  — All tables use UUID generated by @default(uuid())
FOREIGN KEYS  — Enforced at the PostgreSQL level via Prisma relations
UNIQUE        — email (USER), name (FACILITY), name (EQUIPMENT)

BUSINESS RULES ENFORCED AT APPLICATION LAYER:
  R1: RESERVATION.timeEnd > RESERVATION.timeStart
  R2: RESERVATION.timeStart >= CURRENT_DATE + 5 days (lead time)
  R3: EQUIPMENT_REQUEST.quantityRequested ≤ EQUIPMENT.available
  R4: WORKFLOW_STAGE with status='pending' may only be approved/rejected once
  R5: FACILITY with isAvailable=FALSE cannot be set as RESERVATION.facilityId
  R6: BLOCKED_DATE.dateEnd >= BLOCKED_DATE.dateStart
  R7: Only one WORKFLOW_STAGE per RESERVATION may have status='pending' at any time
  R8: PAYMENT.amountPaid ≤ PAYMENT.amountDue
```
