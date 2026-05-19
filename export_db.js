import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();

const DDL = `-- ============================================================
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
`;

function escapeString(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return val.toString();
  if (val instanceof Date) return `'${val.toISOString()}'`;
  return `'${val.replace(/'/g, "''")}'`;
}

async function exportTable(modelName, tableName, columns) {
  console.log(`Exporting ${modelName}...`);
  const records = await prisma[modelName].findMany();
  let sql = `-- Seeding table "${tableName}" (${records.length} records)\n`;
  if (records.length === 0) return sql + '\n';

  for (const record of records) {
    const colList = columns.map(c => `"${c}"`).join(', ');
    const valList = columns.map(c => escapeString(record[c])).join(', ');
    sql += `INSERT INTO "${tableName}" (${colList}) VALUES (${valList});\n`;
  }
  return sql + '\n';
}

async function main() {
  try {
    let out = DDL + '\n\n-- ============================================================\n-- SEED DATA INSERTS\n-- ============================================================\n\n';
    
    // User
    out += await exportTable('user', 'User', [
      'id', 'email', 'name', 'role', 'subtype', 'department', 'idNumber', 'organizations', 'passwordHash', 'isVerified', 'createdAt', 'updatedAt'
    ]);

    // Facility
    out += await exportTable('facility', 'Facility', [
      'id', 'name', 'type', 'capacity', 'isAvailable', 'createdAt'
    ]);

    // Resource
    out += await exportTable('resource', 'Resource', [
      'id', 'name', 'category', 'quantity', 'condition', 'location', 'notes', 'managedBy', 'minStockAlert', 'lastMaintained', 'createdAt', 'updatedAt'
    ]);

    // BlockedDate
    out += await exportTable('blockedDate', 'BlockedDate', [
      'id', 'facilityId', 'dateStart', 'dateEnd', 'reason', 'blockedBy', 'createdAt'
    ]);

    // Reservation
    out += await exportTable('reservation', 'Reservation', [
      'id', 'purpose', 'activityType', 'status', 'expectedAttendees', 'suspendClasses', 'timeStart', 'timeEnd',
      'adviserName', 'adviserEmail', 'adviserStatus', 'adviserDeclineReason', 'endorsedAdviserName', 'endorsedAdviserEmail',
      'layoutFileUrl', 'layoutDescription', 'requestingOrg', 'agreedToGuidelines', 'createdAt', 'updatedAt', 'userId', 'facilityId'
    ]);

    // WorkflowStage
    out += await exportTable('workflowStage', 'WorkflowStage', [
      'id', 'stageOrder', 'stageName', 'roleType', 'status', 'comments', 'approvedAt', 'reservationId'
    ]);

    // Notification
    out += await exportTable('notification', 'Notification', [
      'id', 'type', 'title', 'message', 'read', 'createdAt', 'userId', 'reservationId'
    ]);

    // ResourceRequest
    out += await exportTable('resourceRequest', 'ResourceRequest', [
      'id', 'reservationId', 'resourceId', 'quantityRequested', 'status', 'createdAt', 'updatedAt'
    ]);

    // Payment
    out += await exportTable('payment', 'Payment', [
      'id', 'reservationId', 'amountDue', 'amountPaid', 'paymentStatus', 'paymentMethod', 'paymentDate', 'orNumber',
      'receiptPhotoUrl', 'paymentDeadline', 'verifiedBy', 'verifiedAt', 'rejectionReason', 'notes', 'createdAt', 'updatedAt'
    ]);

    // ReservationPersonnel
    out += await exportTable('reservationPersonnel', 'ReservationPersonnel', [
      'id', 'reservationId', 'role'
    ]);

    // AuditLog
    out += await exportTable('auditLog', 'AuditLog', [
      'id', 'action', 'entityType', 'entityId', 'oldValue', 'newValue', 'performedBy', 'createdAt', 'userId'
    ]);

    const backupPath = path.join(__dirname, 'database_backup.sql');
    fs.writeFileSync(backupPath, out);
    console.log(`\n🎉 Database backup successfully created at: ${backupPath}`);
  } catch (err) {
    console.error('Error exporting database:', err);
  } finally {
    await prisma.$disconnect();
  }
}

main();
