-- Tenant-safe composite foreign keys migration
-- Why: single-column FK by id allows cross-tenant linkage if application checks are bypassed.
-- How: enforce composite uniqueness (tenantId, id) on referenced tables and
-- rewire FK constraints to reference (tenantId, foreignId) pairs.
--
-- Pre-migration data validation (run manually and fix rows if any query returns data):
-- 1) Booking cross-tenant checks
--    booking -> staff/service/location/customer tenant mismatch
-- 2) BookingHold cross-tenant checks
-- 3) Staff.location tenant mismatch
-- 4) Service.location tenant mismatch
-- 5) StaffService tenant mismatch against staff/service
-- 6) WorkingHours/TimeOff tenant mismatch against staff
-- 7) RefreshSession tenant mismatch against user

BEGIN;

-- 1) Composite uniqueness required for composite FK targets.
CREATE UNIQUE INDEX IF NOT EXISTS "User_tenantId_id_key" ON "User" ("tenantId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS "Location_tenantId_id_key" ON "Location" ("tenantId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS "Staff_tenantId_id_key" ON "Staff" ("tenantId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS "Service_tenantId_id_key" ON "Service" ("tenantId", "id");
CREATE UNIQUE INDEX IF NOT EXISTS "Customer_tenantId_id_key" ON "Customer" ("tenantId", "id");

-- 2) Supporting indexes for composite FK lookups.
CREATE INDEX IF NOT EXISTS "Booking_tenantId_locationId_idx" ON "Booking" ("tenantId", "locationId");
CREATE INDEX IF NOT EXISTS "Booking_tenantId_serviceId_idx" ON "Booking" ("tenantId", "serviceId");
CREATE INDEX IF NOT EXISTS "Booking_tenantId_customerId_idx" ON "Booking" ("tenantId", "customerId");
CREATE INDEX IF NOT EXISTS "BookingHold_tenantId_locationId_idx" ON "BookingHold" ("tenantId", "locationId");
CREATE INDEX IF NOT EXISTS "BookingHold_tenantId_serviceId_idx" ON "BookingHold" ("tenantId", "serviceId");
CREATE INDEX IF NOT EXISTS "BookingHold_tenantId_customerId_idx" ON "BookingHold" ("tenantId", "customerId");

-- 3) Drop old single-column FK constraints (if present).
ALTER TABLE "RefreshSession" DROP CONSTRAINT IF EXISTS "RefreshSession_userId_fkey";

ALTER TABLE "Staff" DROP CONSTRAINT IF EXISTS "Staff_locationId_fkey";
ALTER TABLE "Service" DROP CONSTRAINT IF EXISTS "Service_locationId_fkey";

ALTER TABLE "StaffService" DROP CONSTRAINT IF EXISTS "StaffService_staffId_fkey";
ALTER TABLE "StaffService" DROP CONSTRAINT IF EXISTS "StaffService_serviceId_fkey";

ALTER TABLE "WorkingHours" DROP CONSTRAINT IF EXISTS "WorkingHours_staffId_fkey";
ALTER TABLE "TimeOff" DROP CONSTRAINT IF EXISTS "TimeOff_staffId_fkey";

ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_locationId_fkey";
ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_staffId_fkey";
ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_serviceId_fkey";
ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_customerId_fkey";

ALTER TABLE "BookingHold" DROP CONSTRAINT IF EXISTS "BookingHold_locationId_fkey";
ALTER TABLE "BookingHold" DROP CONSTRAINT IF EXISTS "BookingHold_staffId_fkey";
ALTER TABLE "BookingHold" DROP CONSTRAINT IF EXISTS "BookingHold_serviceId_fkey";
ALTER TABLE "BookingHold" DROP CONSTRAINT IF EXISTS "BookingHold_customerId_fkey";

-- 4) Add tenant-safe composite FK constraints.
ALTER TABLE "RefreshSession"
  ADD CONSTRAINT "RefreshSession_tenantId_userId_fkey"
  FOREIGN KEY ("tenantId", "userId") REFERENCES "User"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Staff"
  ADD CONSTRAINT "Staff_tenantId_locationId_fkey"
  FOREIGN KEY ("tenantId", "locationId") REFERENCES "Location"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Service"
  ADD CONSTRAINT "Service_tenantId_locationId_fkey"
  FOREIGN KEY ("tenantId", "locationId") REFERENCES "Location"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffService"
  ADD CONSTRAINT "StaffService_tenantId_staffId_fkey"
  FOREIGN KEY ("tenantId", "staffId") REFERENCES "Staff"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StaffService"
  ADD CONSTRAINT "StaffService_tenantId_serviceId_fkey"
  FOREIGN KEY ("tenantId", "serviceId") REFERENCES "Service"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WorkingHours"
  ADD CONSTRAINT "WorkingHours_tenantId_staffId_fkey"
  FOREIGN KEY ("tenantId", "staffId") REFERENCES "Staff"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TimeOff"
  ADD CONSTRAINT "TimeOff_tenantId_staffId_fkey"
  FOREIGN KEY ("tenantId", "staffId") REFERENCES "Staff"("tenantId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_tenantId_locationId_fkey"
  FOREIGN KEY ("tenantId", "locationId") REFERENCES "Location"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_tenantId_staffId_fkey"
  FOREIGN KEY ("tenantId", "staffId") REFERENCES "Staff"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_tenantId_serviceId_fkey"
  FOREIGN KEY ("tenantId", "serviceId") REFERENCES "Service"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_tenantId_customerId_fkey"
  FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BookingHold"
  ADD CONSTRAINT "BookingHold_tenantId_locationId_fkey"
  FOREIGN KEY ("tenantId", "locationId") REFERENCES "Location"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BookingHold"
  ADD CONSTRAINT "BookingHold_tenantId_staffId_fkey"
  FOREIGN KEY ("tenantId", "staffId") REFERENCES "Staff"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BookingHold"
  ADD CONSTRAINT "BookingHold_tenantId_serviceId_fkey"
  FOREIGN KEY ("tenantId", "serviceId") REFERENCES "Service"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BookingHold"
  ADD CONSTRAINT "BookingHold_tenantId_customerId_fkey"
  FOREIGN KEY ("tenantId", "customerId") REFERENCES "Customer"("tenantId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;

