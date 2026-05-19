-- ============================================================
-- F.R.E.A.S. PostgreSQL Database Schema
-- Generated for Local Host Deployment & Testing
-- ============================================================

DROP TABLE IF EXISTS "AuditLog" CASCADE;
DROP TABLE IF EXISTS "ReservationPersonnel" CASCADE;
DROP TABLE IF EXISTS "Payment" CASCADE;
DROP TABLE IF EXISTS "BlockedDate" CASCADE;
DROP TABLE IF EXISTS "ResourceRequest" CASCADE;
DROP TABLE IF EXISTS "Resource" CASCADE;
DROP TABLE IF EXISTS "Notification" CASCADE;
DROP TABLE IF EXISTS "WorkflowStage" CASCADE;
DROP TABLE IF EXISTS "Reservation" CASCADE;
DROP TABLE IF EXISTS "Facility" CASCADE;
DROP TABLE IF EXISTS "User" CASCADE;

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "subtype" TEXT,
    "department" TEXT,
    "idNumber" TEXT,
    "organizations" TEXT,
    "passwordHash" TEXT NOT NULL,
    "isVerified" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Facility" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 0,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Facility_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Reservation" (
    "id" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "activityType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "expectedAttendees" INTEGER NOT NULL DEFAULT 0,
    "suspendClasses" BOOLEAN NOT NULL DEFAULT false,
    "timeStart" TIMESTAMP(3) NOT NULL,
    "timeEnd" TIMESTAMP(3) NOT NULL,
    "adviserName" TEXT,
    "adviserEmail" TEXT,
    "adviserStatus" TEXT DEFAULT 'not_required',
    "adviserDeclineReason" TEXT,
    "endorsedAdviserName" TEXT,
    "endorsedAdviserEmail" TEXT,
    "layoutFileUrl" TEXT,
    "layoutDescription" TEXT,
    "requestingOrg" TEXT,
    "agreedToGuidelines" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkflowStage" (
    "id" TEXT NOT NULL,
    "stageOrder" INTEGER NOT NULL,
    "stageName" TEXT NOT NULL,
    "roleType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "comments" TEXT,
    "approvedAt" TIMESTAMP(3),
    "reservationId" TEXT NOT NULL,

    CONSTRAINT "WorkflowStage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "reservationId" TEXT,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Resource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "condition" TEXT NOT NULL DEFAULT 'good',
    "location" TEXT,
    "notes" TEXT,
    "managedBy" TEXT NOT NULL DEFAULT 'gbmo',
    "minStockAlert" INTEGER,
    "lastMaintained" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Resource_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ResourceRequest" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "quantityRequested" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResourceRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BlockedDate" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "dateStart" TIMESTAMP(3) NOT NULL,
    "dateEnd" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "blockedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlockedDate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "amountDue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountPaid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "paymentStatus" TEXT NOT NULL DEFAULT 'unpaid',
    "paymentMethod" TEXT,
    "paymentDate" TIMESTAMP(3),
    "orNumber" TEXT,
    "receiptPhotoUrl" TEXT,
    "paymentDeadline" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReservationPersonnel" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,

    CONSTRAINT "ReservationPersonnel_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "performedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "Facility_name_key" ON "Facility"("name");
CREATE UNIQUE INDEX "Resource_name_key" ON "Resource"("name");

ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Reservation" ADD CONSTRAINT "Reservation_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowStage" ADD CONSTRAINT "WorkflowStage_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ResourceRequest" ADD CONSTRAINT "ResourceRequest_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ResourceRequest" ADD CONSTRAINT "ResourceRequest_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BlockedDate" ADD CONSTRAINT "BlockedDate_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReservationPersonnel" ADD CONSTRAINT "ReservationPersonnel_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ============================================================
-- SEED DATA INSERTS
-- ============================================================

-- Seeding table "User" (29 records)
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('a754ecf3-5229-44d1-bd9a-dad6532b174e', 'student@unc.edu.ph', 'Juan Dela Cruz', 'student', NULL, 'College of Computer Studies', NULL, NULL, '$2b$10$XJLRe4jIpE0PmGSPqXkJVe/Lv8S4wPb1ahQ0wlpVwR5CYAyu3a1di', TRUE, '2026-05-17T11:51:22.128Z', '2026-05-17T11:51:22.128Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('53a69bdb-b487-46b9-9618-d10884e15907', 'dean.cs@unc.edu.ph', 'Dr. Roberto Cruz', 'faculty', 'dean', 'College of Computer Studies', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:22.239Z', '2026-05-17T11:51:22.239Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('426094a0-9fb9-489f-a6f7-dc95d8d2b5ab', 'dean.ea@unc.edu.ph', 'Dr. Maria Santos', 'faculty', 'dean', 'College of Engineering and Architecture', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:22.327Z', '2026-05-17T11:51:22.327Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('3779ef17-61ce-4afd-9a53-e638751ba30e', 'dean.ba@unc.edu.ph', 'Dr. Juan Reyes', 'faculty', 'dean', 'College of Business and Accountancy', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:22.371Z', '2026-05-17T11:51:22.371Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('9f5edd59-4f2e-4e57-ae3d-4ed6a4e66b77', 'dean.as@unc.edu.ph', 'Dr. Elena Gomez', 'faculty', 'dean', 'College of Arts and Sciences', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:22.417Z', '2026-05-17T11:51:22.417Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('67d6400d-3635-4450-b877-bcafbc67b666', 'dean.nur@unc.edu.ph', 'Dr. Clara Perez', 'faculty', 'dean', 'College of Nursing', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:22.461Z', '2026-05-17T11:51:22.461Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('3cdde034-375b-43b9-9430-22b77181d505', 'dean.cje@unc.edu.ph', 'Dr. Antonio Luna', 'faculty', 'dean', 'College of Criminal Justice Education', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:22.508Z', '2026-05-17T11:51:22.508Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('235161c6-2524-4823-9030-4dcdd3fd0bab', 'dean.edu@unc.edu.ph', 'Dr. Jose Rizal', 'faculty', 'dean', 'College of Education', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:22.553Z', '2026-05-17T11:51:22.553Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('f376f454-48a4-4e12-95c7-11c2492c76e9', 'coordinator.sa@unc.edu.ph', 'Dr. Maria Santos', 'faculty', 'sac', 'Office of Student Affairs', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:22.597Z', '2026-05-17T11:51:22.597Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('195a5a97-2ac8-4b37-917d-5cc5748b2ac3', 'coord.sportspalace@unc.edu.ph', 'Ms. Ana Reyes', 'staff', 'venue_coordinator', 'Grounds & Buildings Management Office', NULL, NULL, '$2b$10$SKCj8KwJGIxxGmMgvwou/uO/UwZLG9fIqIBAlLN4EYouRZa2Z86cO', TRUE, '2026-05-17T11:51:22.642Z', '2026-05-17T11:51:22.642Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('ff31093e-0500-483b-915b-993c5ae8cce2', 'admin.gbmo@unc.edu.ph', 'Engr. Christian R. Encila', 'admin', 'gbmo', 'Grounds & Buildings Management Office', NULL, NULL, '$2b$10$InAxBtgqXNTdHk2N2iQPe.6XQjC49FehOtaPCRdYoQiSJmzhcLNQW', TRUE, '2026-05-17T11:51:22.687Z', '2026-05-17T11:51:22.687Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('4eaa233a-1a1f-4562-9c5a-5fe5c5c9f8a0', 'admin.vp@unc.edu.ph', 'Engr. Leon B. Palmiero IV', 'admin', 'vp_administration', 'Office of the VP for Administration & Auxiliary Services', NULL, NULL, '$2b$10$InAxBtgqXNTdHk2N2iQPe.6XQjC49FehOtaPCRdYoQiSJmzhcLNQW', TRUE, '2026-05-17T11:51:22.732Z', '2026-05-17T11:51:22.732Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('feb2d9aa-cbaf-4054-a5d9-a721d843c16f', 'safety.officer@unc.edu.ph', 'Mr. Roy Segurado', 'staff', 'safety_officer', 'Safety & Security Office', NULL, NULL, '$2b$10$a7VoNoT5GfyCmaPxsCmHNuRxBlDXhahe.qxcuSAANFa9QQ9003spq', TRUE, '2026-05-17T11:51:22.777Z', '2026-05-17T11:51:22.777Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('0b83e112-91b6-450a-b9c1-6e829edb6bae', 'accountant@unc.edu.ph', 'Sheryl M. Bascuña', 'staff', 'accountant', 'Accounting Office', NULL, NULL, '$2b$10$rXinUdicvoKUrfwktQz1ROJRJNmJVP3RqcBcFHRVlJ0gF3qrbIjoW', TRUE, '2026-05-17T11:51:22.824Z', '2026-05-17T11:51:22.824Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('cac07ecb-4843-4217-ad20-19eaa464a3df', 'staff.janitorial@unc.edu.ph', 'Pedro Santos', 'staff', 'janitorial', 'Janitorial Services', NULL, NULL, '$2b$10$2/3mMFBB4WP3c.9EF8pNLejmnoAD7jjmvg8PvT1TLCDfGIXQvjWeq', TRUE, '2026-05-17T11:51:22.869Z', '2026-05-17T11:51:22.869Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('b3543768-93c0-4cda-a47e-f9252d3ba4c5', 'staff.security@unc.edu.ph', 'Sgt. Ramon dela Cruz', 'staff', 'security', 'Security Office', NULL, NULL, '$2b$10$2/3mMFBB4WP3c.9EF8pNLejmnoAD7jjmvg8PvT1TLCDfGIXQvjWeq', TRUE, '2026-05-17T11:51:22.916Z', '2026-05-17T11:51:22.916Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('d778c90a-1d22-4c7a-a18d-67cc03482ec5', 'staff.electrician@unc.edu.ph', 'Mario Electricista', 'staff', 'electrician', 'Facilities & Maintenance', NULL, NULL, '$2b$10$2/3mMFBB4WP3c.9EF8pNLejmnoAD7jjmvg8PvT1TLCDfGIXQvjWeq', TRUE, '2026-05-17T11:51:22.960Z', '2026-05-17T11:51:22.960Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('805487ef-ad8f-4956-984c-239ded4a1710', 'staff.operator@unc.edu.ph', 'Frank Operator', 'staff', 'operator', 'Technical Services', NULL, NULL, '$2b$10$2/3mMFBB4WP3c.9EF8pNLejmnoAD7jjmvg8PvT1TLCDfGIXQvjWeq', TRUE, '2026-05-17T11:51:23.005Z', '2026-05-17T11:51:23.005Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('ca6c0ead-43c7-4c10-8c17-a4170edadc1f', 'staff.ict@unc.edu.ph', 'Lenny Technico', 'staff', 'ict_technician', 'ICT Services', NULL, NULL, '$2b$10$2/3mMFBB4WP3c.9EF8pNLejmnoAD7jjmvg8PvT1TLCDfGIXQvjWeq', TRUE, '2026-05-17T11:51:23.049Z', '2026-05-17T11:51:23.049Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('646ce16f-2947-4b0e-b6ee-c6e33c04d4d7', 'ict.head@unc.edu.ph', 'Ronald G. Delos Santos', 'staff', 'ict_head', 'Information and Communications Technology Office', NULL, NULL, '$2b$10$2/3mMFBB4WP3c.9EF8pNLejmnoAD7jjmvg8PvT1TLCDfGIXQvjWeq', TRUE, '2026-05-17T11:51:23.094Z', '2026-05-17T11:51:23.094Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('37e450ec-331c-480f-b61a-0a45475a1e7c', 'staff.sound@unc.edu.ph', 'Ricky Soundman', 'staff', 'sound_operator', 'Technical Services', NULL, NULL, '$2b$10$2/3mMFBB4WP3c.9EF8pNLejmnoAD7jjmvg8PvT1TLCDfGIXQvjWeq', TRUE, '2026-05-17T11:51:23.139Z', '2026-05-17T11:51:23.139Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('98f22325-a8f0-47e2-b08e-d35d39c0ed69', 'staff.generator@unc.edu.ph', 'Greg Genset', 'staff', 'generator_operator', 'Facilities & Maintenance', NULL, NULL, '$2b$10$2/3mMFBB4WP3c.9EF8pNLejmnoAD7jjmvg8PvT1TLCDfGIXQvjWeq', TRUE, '2026-05-17T11:51:23.184Z', '2026-05-17T11:51:23.184Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('522688ac-8d67-471d-b9d7-f291c4f0999f', 'guest@example.com', 'Maria Clara Foundation', 'guest', NULL, 'External Organization', NULL, NULL, '$2b$10$KxpS4BEE8W0WVLuplz8BIuGMTw.w3WZZAFEb7.5IAgRGIpYa4.tXG', TRUE, '2026-05-17T11:51:23.229Z', '2026-05-17T11:51:23.229Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('9064471e-d991-4a87-8403-1426944a7530', 'faculty.elem@unc.edu.ph', 'Mrs. Elem Teacher', 'faculty', 'regular', 'Elementary', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:23.274Z', '2026-05-17T11:51:23.274Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('0531f74a-f0ec-4d22-82db-48e5353008cf', 'faculty.jhs@unc.edu.ph', 'Mr. JHS Teacher', 'faculty', 'regular', 'Junior High School', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:23.319Z', '2026-05-17T11:51:23.319Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('f9aca763-f705-4aed-8e9d-09e70f50ad63', 'faculty.shs@unc.edu.ph', 'Ms. SHS Teacher', 'faculty', 'regular', 'Senior High School', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:23.363Z', '2026-05-17T11:51:23.363Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('9f90e080-4c46-42a6-9fed-7ad7ef6343de', 'student.jhs@unc.edu.ph', 'JHS Student', 'student', '7-10th_grade', 'Junior High School', NULL, NULL, '$2b$10$XJLRe4jIpE0PmGSPqXkJVe/Lv8S4wPb1ahQ0wlpVwR5CYAyu3a1di', TRUE, '2026-05-17T11:51:23.408Z', '2026-05-17T11:51:23.408Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('ebe17cb0-f81e-4935-a104-01820f4346ac', 'student.shs@unc.edu.ph', 'SHS Student', 'student', '11-12th_grade', 'Senior High School', NULL, NULL, '$2b$10$XJLRe4jIpE0PmGSPqXkJVe/Lv8S4wPb1ahQ0wlpVwR5CYAyu3a1di', TRUE, '2026-05-17T11:51:23.453Z', '2026-05-17T11:51:23.453Z');
INSERT INTO "User" ("id", "email", "name", "role", "subtype", "department", "idNumber", "organizations", "passwordHash", "isVerified", "createdAt", "updatedAt") VALUES ('67c5e81c-a5e3-4565-a7b7-79ade1ef7451', 'faculty.advisor@unc.edu.ph', 'Ms. Luisa M. Bautista', 'faculty', 'advisor', 'College of Computer Studies', NULL, NULL, '$2b$10$KDV96zHy3z4l0XgzOLNbleYdqGGnU9pqSs9HiYOPMn1Sb4e6b/ley', TRUE, '2026-05-17T11:51:23.497Z', '2026-05-17T11:51:23.497Z');

-- Seeding table "Facility" (9 records)
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('b4a7487b-eb6d-454e-a874-0d9c073ac389', 'Sports Palace', 'sports', 3000, TRUE, '2026-05-17T11:51:23.542Z');
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('0f281343-e3af-481c-b07b-1a3395b44b6a', 'Covered Court A', 'sports', 500, TRUE, '2026-05-17T11:51:23.633Z');
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('dc3081de-3d21-44d1-bb9d-dd5f1ad3ad30', 'Covered Court B', 'sports', 500, TRUE, '2026-05-17T11:51:23.678Z');
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('a3169f47-5386-4108-970b-5b674b2221db', 'Student Pavilion', 'sports', 200, TRUE, '2026-05-17T11:51:23.723Z');
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('eed4d1af-0bda-43ee-9381-55c7fb8e1155', 'Chapel', 'events', 300, TRUE, '2026-05-17T11:51:23.768Z');
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('3946ee92-17ad-4c08-8004-0766c8032c72', 'Social Hall', 'events', 250, TRUE, '2026-05-17T11:51:23.813Z');
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('97125538-ae88-4a0b-988a-e0e54048bf30', 'AVR / E-Library', 'academic', 100, TRUE, '2026-05-17T11:51:23.861Z');
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('5358fb03-df77-44c1-b486-7bed8e2fa72b', 'AVR-EA', 'academic', 80, TRUE, '2026-05-17T11:51:23.905Z');
INSERT INTO "Facility" ("id", "name", "type", "capacity", "isAvailable", "createdAt") VALUES ('8394af21-487f-4b92-a9e1-dbdfcbb95d7a', 'Dance Studio', 'academic', 40, TRUE, '2026-05-17T11:51:23.949Z');

-- Seeding table "Resource" (20 records)
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('85638d72-f543-47d8-8d3a-4ce05e3bb8b4', 'Sound System', 'ict', 2, 'good', 'AV Storage Room', NULL, 'ict', 1, NULL, '2026-05-17T11:51:23.995Z', '2026-05-17T11:51:23.995Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('e73ca9ea-59c3-4c5c-97fa-db21cbb7820d', 'Microphone (Wireless)', 'ict', 10, 'good', 'AV Storage Room', NULL, 'ict', 2, NULL, '2026-05-17T11:51:24.089Z', '2026-05-17T11:51:24.089Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('c13ff7b9-d705-493f-8625-5232e987c274', 'Computer', 'ict', 4, 'good', 'ICT Office', NULL, 'ict', 1, NULL, '2026-05-17T11:51:24.135Z', '2026-05-17T11:51:24.135Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('4f875ce5-93df-4690-8836-9d42c66e8498', 'Printer', 'ict', 3, 'good', 'ICT Office', NULL, 'ict', 1, NULL, '2026-05-17T11:51:24.183Z', '2026-05-17T11:51:24.183Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('9d3442b6-3436-41cf-8bda-093b281fa944', 'Multi-Media Projector', 'ict', 5, 'good', 'AV Storage Room', NULL, 'ict', 1, NULL, '2026-05-17T11:51:24.227Z', '2026-05-17T11:51:24.227Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('ac8312db-0db0-463f-bc1b-65201f76cc03', 'Projection Screen', 'ict', 4, 'good', 'AV Storage Room', NULL, 'ict', 1, NULL, '2026-05-17T11:51:24.275Z', '2026-05-17T11:51:24.275Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('ab366bb3-b696-48d8-b143-c37ba0581143', 'LED Wall', 'ict', 1, 'good', 'Main Auditorium', NULL, 'ict', 1, NULL, '2026-05-17T11:51:24.319Z', '2026-05-17T11:51:24.319Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('e2b584f8-0d1c-413f-bfb2-6ad32e8a7ba1', 'Philippine Flag', 'physical', 2, 'good', 'GBMO Office', NULL, 'gbmo', NULL, NULL, '2026-05-17T11:51:24.365Z', '2026-05-17T11:51:24.365Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('d62c39c8-081d-418f-ad67-c3a27b5590b0', 'UNC Flag', 'physical', 3, 'good', 'GBMO Office', NULL, 'gbmo', NULL, NULL, '2026-05-17T11:51:24.454Z', '2026-05-17T11:51:24.454Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('39c96401-a1f4-4add-9ba9-262388150491', 'Rostrum', 'physical', 2, 'good', 'GBMO Warehouse', NULL, 'gbmo', NULL, NULL, '2026-05-17T11:51:24.499Z', '2026-05-17T11:51:24.499Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('a88e19d5-8116-406a-9d4b-2a9a5ff1f0a9', 'Red Carpet', 'physical', 2, 'good', 'GBMO Warehouse', NULL, 'gbmo', NULL, NULL, '2026-05-17T11:51:24.544Z', '2026-05-17T11:51:24.544Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('4cda487e-005b-4bd3-adfa-051c7a48a9d2', 'Standby Generator', 'physical', 2, 'good', 'GBMO Warehouse', NULL, 'gbmo', NULL, NULL, '2026-05-17T11:51:24.588Z', '2026-05-17T11:51:24.588Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('5d1aba5c-ed70-4e5b-b7b8-b1d12163d0f8', 'Aeratron', 'physical', 3, 'good', 'GBMO Warehouse', NULL, 'gbmo', NULL, NULL, '2026-05-17T11:51:24.633Z', '2026-05-17T11:51:24.633Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('0ce4d6c0-13ad-4663-999e-be00cc21c110', 'Air Conditioner', 'quantity', 8, 'good', 'GBMO Warehouse', NULL, 'gbmo', 2, NULL, '2026-05-17T11:51:24.678Z', '2026-05-17T11:51:24.678Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('0f866778-743a-4f52-97cf-ce53d4f173a8', 'Air Cooler', 'quantity', 10, 'good', 'GBMO Warehouse', NULL, 'gbmo', 2, NULL, '2026-05-17T11:51:24.723Z', '2026-05-17T11:51:24.723Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('1bc70eb9-9a99-4710-b5ee-1ebd41eb5f88', 'Mako Fan', 'quantity', 15, 'good', 'GBMO Warehouse', NULL, 'gbmo', 3, NULL, '2026-05-17T11:51:24.768Z', '2026-05-17T11:51:24.768Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('5fefa98a-c5ba-4a75-a7e3-bfa6ca1bd76f', 'Display Boards', 'quantity', 12, 'good', 'GBMO Warehouse', NULL, 'gbmo', 2, NULL, '2026-05-17T11:51:24.813Z', '2026-05-17T11:51:24.813Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('4bd7a6ad-9e7c-4bd8-9440-7ef586a7386a', 'Pavilion Table', 'quantity', 20, 'good', 'GBMO Warehouse', NULL, 'gbmo', 4, NULL, '2026-05-17T11:51:24.858Z', '2026-05-17T11:51:24.858Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('35ecf259-952e-487e-9e5e-499e49bc96a5', 'Monobloc Chairs', 'quantity', 200, 'fair', 'GBMO Warehouse', NULL, 'gbmo', 20, NULL, '2026-05-17T11:51:24.903Z', '2026-05-17T11:51:24.903Z');
INSERT INTO "Resource" ("id", "name", "category", "quantity", "condition", "location", "notes", "managedBy", "minStockAlert", "lastMaintained", "createdAt", "updatedAt") VALUES ('dee35e17-869b-4fd9-b955-9ca6c58a2b3f', 'Long Table', 'quantity', 30, 'good', 'GBMO Warehouse', NULL, 'gbmo', 5, NULL, '2026-05-17T11:51:24.949Z', '2026-05-17T11:51:24.949Z');

-- Seeding table "BlockedDate" (0 records)

-- Seeding table "Reservation" (2 records)
INSERT INTO "Reservation" ("id", "purpose", "activityType", "status", "expectedAttendees", "suspendClasses", "timeStart", "timeEnd", "adviserName", "adviserEmail", "adviserStatus", "adviserDeclineReason", "endorsedAdviserName", "endorsedAdviserEmail", "layoutFileUrl", "layoutDescription", "requestingOrg", "agreedToGuidelines", "createdAt", "updatedAt", "userId", "facilityId") VALUES ('d34f33c2-4c5d-4e12-9ef7-cff579599914', 'Test Event', 'student', 'pending', 1500, FALSE, '2026-05-25T17:31:00.000Z', '2026-05-26T05:31:00.000Z', 'Ms. Luisa M. Bautista', 'faculty.advisor@unc.edu.ph', 'pending', NULL, NULL, NULL, '', '', NULL, TRUE, '2026-05-18T17:33:37.921Z', '2026-05-18T17:33:37.921Z', 'a754ecf3-5229-44d1-bd9a-dad6532b174e', 'b4a7487b-eb6d-454e-a874-0d9c073ac389');
INSERT INTO "Reservation" ("id", "purpose", "activityType", "status", "expectedAttendees", "suspendClasses", "timeStart", "timeEnd", "adviserName", "adviserEmail", "adviserStatus", "adviserDeclineReason", "endorsedAdviserName", "endorsedAdviserEmail", "layoutFileUrl", "layoutDescription", "requestingOrg", "agreedToGuidelines", "createdAt", "updatedAt", "userId", "facilityId") VALUES ('d82f4508-e7c8-4cfe-b262-98bf655adc82', 'ee', 'student', 'pending', 888, FALSE, '2026-05-26T18:00:00.000Z', '2026-05-27T06:00:00.000Z', 'Ms. Luisa M. Bautista', 'faculty.advisor@unc.edu.ph', 'pending', NULL, NULL, NULL, '', '', NULL, TRUE, '2026-05-18T18:03:01.370Z', '2026-05-18T18:03:01.370Z', 'a754ecf3-5229-44d1-bd9a-dad6532b174e', 'b4a7487b-eb6d-454e-a874-0d9c073ac389');

-- Seeding table "WorkflowStage" (12 records)
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('f5ee370d-f885-4204-9037-370b3eed4f71', 1, 'Safety Officer (Safety Compliance)', 'safety-officer', 'pending', NULL, NULL, 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('fafba9e6-d5f7-4de7-bd0b-85f700c816b1', 2, 'Dean / Department Head', 'initial-faculty', 'waiting', NULL, NULL, 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('1999d05a-0a77-4a90-9ec1-e1098b3345ee', 3, 'Venue Coordinator (GBMO Staff)', 'venue-coordinator', 'waiting', NULL, NULL, 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('ba8b848d-4781-4aa4-9ac1-b0b8cba6aab4', 4, 'Grounds and Buildings Superintendent', 'final-admin', 'waiting', NULL, NULL, 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('caffa8a9-0ffa-4a93-bae3-79308e76f9ee', 5, 'Chief Financial Officer (Payment Verification)', 'accountant', 'waiting', NULL, NULL, 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('3225a9b2-a478-4822-9f32-bc1198ef4bb0', 6, 'VP for Administration & Auxiliary Services', 'vp-admin', 'waiting', NULL, NULL, 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('58ee3923-e694-41b4-97a5-0264d6cafcf0', 3, 'Venue Coordinator (GBMO Staff)', 'venue-coordinator', 'waiting', NULL, NULL, 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('1582b1c9-c785-4568-8b64-c48a77c1f5d1', 4, 'Grounds and Buildings Superintendent', 'final-admin', 'waiting', NULL, NULL, 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('c6a945a1-5316-49f7-9699-84f6eb481259', 5, 'Chief Financial Officer (Payment Verification)', 'accountant', 'waiting', NULL, NULL, 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('e6b612dc-f3ad-40e3-897d-b5040fb440a0', 6, 'VP for Administration & Auxiliary Services', 'vp-admin', 'waiting', NULL, NULL, 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('9e84bf58-4369-475d-a6bf-7ea878a9d331', 1, 'Safety Officer (Safety Compliance)', 'safety-officer', 'approved', '', '2026-05-18T18:47:04.947Z', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "WorkflowStage" ("id", "stageOrder", "stageName", "roleType", "status", "comments", "approvedAt", "reservationId") VALUES ('28f27e4b-3ffb-433b-8b65-6b1ace39a183', 2, 'Dean / Department Head', 'initial-faculty', 'pending', NULL, NULL, 'd82f4508-e7c8-4cfe-b262-98bf655adc82');

-- Seeding table "Notification" (23 records)
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('85931ccb-4a56-41e2-9f54-223e08e4d22e', 'submission', 'Request Submitted ✅', 'Your reservation for "Sports Palace" has been submitted and is pending approval.', FALSE, '2026-05-18T17:33:42.020Z', 'a754ecf3-5229-44d1-bd9a-dad6532b174e', 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('46eabc94-16b8-4eec-9840-988ba6390f94', 'pending', 'New Request Needs Your Review', 'Juan Dela Cruz submitted a facility reservation for "Sports Palace" requiring your approval (Safety Officer (Safety Compliance)).', FALSE, '2026-05-18T17:33:44.173Z', 'feb2d9aa-cbaf-4054-a5d9-a721d843c16f', 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('32f7008a-cc1e-43b5-b26c-01e4eff33cd2', 'personnel', '📋 Personnel Assignment', 'You are needed for an event at "Sports Palace" on May 25, 2026. Purpose: Test Event', FALSE, '2026-05-18T17:33:46.348Z', 'cac07ecb-4843-4217-ad20-19eaa464a3df', 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('2ebdbaff-ef64-481d-89f9-1f99f22b5f1f', 'personnel', '📋 Personnel Assignment', 'You are needed for an event at "Sports Palace" on May 25, 2026. Purpose: Test Event', FALSE, '2026-05-18T17:33:47.421Z', '805487ef-ad8f-4956-984c-239ded4a1710', 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('9228efb6-7de6-4f1a-b25a-ecfa37faa1a5', 'adviser', '📋 Adviser Confirmation Requested', 'Juan Dela Cruz has named you as the adviser for their reservation at "Sports Palace". Please confirm your attendance from your dashboard.', FALSE, '2026-05-18T17:33:49.567Z', '67c5e81c-a5e3-4565-a7b7-79ade1ef7451', 'd34f33c2-4c5d-4e12-9ef7-cff579599914');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('91ab5f40-da44-4f49-b628-c4c19e795c78', 'submission', 'Request Submitted ✅', 'Your reservation for "Sports Palace" has been submitted and is pending approval.', FALSE, '2026-05-18T18:03:05.410Z', 'a754ecf3-5229-44d1-bd9a-dad6532b174e', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('263fe019-e867-4d13-af3c-7d05f19a7e8a', 'pending', 'New Request Needs Your Review', 'Juan Dela Cruz submitted a facility reservation for "Sports Palace" requiring your approval (Safety Officer (Safety Compliance)).', FALSE, '2026-05-18T18:03:07.532Z', 'feb2d9aa-cbaf-4054-a5d9-a721d843c16f', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('1ba09466-7ee5-4735-a27c-331ea06bda38', 'personnel', '📋 Personnel Assignment', 'You are needed for an event at "Sports Palace" on May 26, 2026. Purpose: ee', FALSE, '2026-05-18T18:03:09.676Z', 'd778c90a-1d22-4c7a-a18d-67cc03482ec5', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('574065ae-d4d4-4f5f-a69e-212978ee05c4', 'personnel', '📋 Personnel Assignment', 'You are needed for an event at "Sports Palace" on May 26, 2026. Purpose: ee', FALSE, '2026-05-18T18:03:10.735Z', '37e450ec-331c-480f-b61a-0a45475a1e7c', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('fd87f9a7-c45f-42ca-8da7-df3781aae312', 'adviser', '📋 Adviser Confirmation Requested', 'Juan Dela Cruz has named you as the adviser for their reservation at "Sports Palace". Please confirm your attendance from your dashboard.', FALSE, '2026-05-18T18:03:12.854Z', '67c5e81c-a5e3-4565-a7b7-79ade1ef7451', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('e870d503-76af-4751-a47a-49fdeaf756d4', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:08.287Z', '53a69bdb-b487-46b9-9618-d10884e15907', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('f8ffe8a2-28c0-4390-8b57-edbe37b960b4', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:09.407Z', '426094a0-9fb9-489f-a6f7-dc95d8d2b5ab', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('5e4ce216-8e04-456c-894f-f809f9cbe8d3', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:10.518Z', '3779ef17-61ce-4afd-9a53-e638751ba30e', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('a9cb285e-3bd8-4cbc-9eda-94ee01916a1b', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:11.629Z', '9f5edd59-4f2e-4e57-ae3d-4ed6a4e66b77', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('0cb0a60d-9ffb-49ab-8c80-ae1d31300a53', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:12.741Z', '67d6400d-3635-4450-b877-bcafbc67b666', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('b5922740-7eed-4db3-bd9a-f86f552ec357', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:13.852Z', '3cdde034-375b-43b9-9430-22b77181d505', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('ba082014-49ca-4b17-9a85-15d96f4b9724', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:14.965Z', '235161c6-2524-4823-9030-4dcdd3fd0bab', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('ea3941c6-8ae7-43d1-ad9f-ae6fa19a7788', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:16.076Z', 'f376f454-48a4-4e12-95c7-11c2492c76e9', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('c01e7de4-90c8-4aaa-8b1e-4c9feb7b406f', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:17.187Z', '9064471e-d991-4a87-8403-1426944a7530', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('25b4266a-fddb-4f0f-9b43-173ffab1ce1c', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:18.520Z', '0531f74a-f0ec-4d22-82db-48e5353008cf', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('112b3cea-b21b-4fb5-a479-89e2ef60cf45', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:19.631Z', 'f9aca763-f705-4aed-8e9d-09e70f50ad63', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('976eedfa-e469-4c81-86f4-48c8cfd66a5c', 'pending', 'Request Ready for Your Review', 'A reservation for "Sports Palace" by Juan Dela Cruz has passed Stage 1 and now needs your approval (Stage 2: Dean / Department Head).', FALSE, '2026-05-18T18:47:20.742Z', '67c5e81c-a5e3-4565-a7b7-79ade1ef7451', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');
INSERT INTO "Notification" ("id", "type", "title", "message", "read", "createdAt", "userId", "reservationId") VALUES ('6d5daa08-ec84-49f4-b728-0c91dd34dc38', 'approval', 'Stage 1 Approved', 'Your reservation for "Sports Palace" has been approved by Safety Officer (Safety Compliance). Now pending: Dean / Department Head.', FALSE, '2026-05-18T18:47:21.853Z', 'a754ecf3-5229-44d1-bd9a-dad6532b174e', 'd82f4508-e7c8-4cfe-b262-98bf655adc82');

-- Seeding table "ResourceRequest" (4 records)
INSERT INTO "ResourceRequest" ("id", "reservationId", "resourceId", "quantityRequested", "status", "createdAt", "updatedAt") VALUES ('7051f114-b906-448e-97e1-de9444fbba12', 'd34f33c2-4c5d-4e12-9ef7-cff579599914', 'e2b584f8-0d1c-413f-bfb2-6ad32e8a7ba1', 2, 'pending', '2026-05-18T17:33:37.921Z', '2026-05-18T17:33:37.921Z');
INSERT INTO "ResourceRequest" ("id", "reservationId", "resourceId", "quantityRequested", "status", "createdAt", "updatedAt") VALUES ('d04930b6-941d-4246-895f-b86611bb8501', 'd34f33c2-4c5d-4e12-9ef7-cff579599914', 'd62c39c8-081d-418f-ad67-c3a27b5590b0', 3, 'pending', '2026-05-18T17:33:37.921Z', '2026-05-18T17:33:37.921Z');
INSERT INTO "ResourceRequest" ("id", "reservationId", "resourceId", "quantityRequested", "status", "createdAt", "updatedAt") VALUES ('bee35072-bc84-453b-aa81-9e3563c44ff1', 'd34f33c2-4c5d-4e12-9ef7-cff579599914', '5d1aba5c-ed70-4e5b-b7b8-b1d12163d0f8', 3, 'pending', '2026-05-18T17:33:37.921Z', '2026-05-18T17:33:37.921Z');
INSERT INTO "ResourceRequest" ("id", "reservationId", "resourceId", "quantityRequested", "status", "createdAt", "updatedAt") VALUES ('15b3e7f4-c1b0-4c1b-b90d-bd662a3c8b58', 'd82f4508-e7c8-4cfe-b262-98bf655adc82', 'd62c39c8-081d-418f-ad67-c3a27b5590b0', 2, 'pending', '2026-05-18T18:03:01.370Z', '2026-05-18T18:03:01.370Z');

-- Seeding table "Payment" (0 records)

-- Seeding table "ReservationPersonnel" (4 records)
INSERT INTO "ReservationPersonnel" ("id", "reservationId", "role") VALUES ('93f331a8-29d6-47ed-a4e7-0ad39e7e2de7', 'd34f33c2-4c5d-4e12-9ef7-cff579599914', 'janitorial');
INSERT INTO "ReservationPersonnel" ("id", "reservationId", "role") VALUES ('5635f7e3-cecb-42fd-aa98-ed39cda60fe6', 'd34f33c2-4c5d-4e12-9ef7-cff579599914', 'operator');
INSERT INTO "ReservationPersonnel" ("id", "reservationId", "role") VALUES ('13c0fac6-d6d2-4465-a723-414f94ccf52f', 'd82f4508-e7c8-4cfe-b262-98bf655adc82', 'electrician');
INSERT INTO "ReservationPersonnel" ("id", "reservationId", "role") VALUES ('f35c3774-fd50-413f-8c42-b913415c8b08', 'd82f4508-e7c8-4cfe-b262-98bf655adc82', 'sound_operator');

-- Seeding table "AuditLog" (0 records)

