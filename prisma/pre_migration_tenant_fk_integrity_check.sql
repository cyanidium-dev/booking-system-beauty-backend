-- Pre-migration tenant integrity check
-- Purpose: detect rows that will fail composite tenant-aware FK migration.
-- Safe to run in staging/production before `prisma migrate deploy`.
-- This file is read-only (SELECT only).

-- =========================================================
-- Booking -> Staff
-- =========================================================
SELECT
  'Booking->Staff' AS relation_name,
  b.id AS row_id,
  b."tenantId" AS source_tenant_id,
  b."staffId" AS target_id,
  s."tenantId" AS target_tenant_id,
  CASE
    WHEN s.id IS NULL THEN 'missing_target'
    WHEN b."tenantId" <> s."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "Booking" b
LEFT JOIN "Staff" s ON s.id = b."staffId"
WHERE s.id IS NULL OR b."tenantId" <> s."tenantId";

-- Booking -> Service
SELECT
  'Booking->Service' AS relation_name,
  b.id AS row_id,
  b."tenantId" AS source_tenant_id,
  b."serviceId" AS target_id,
  s."tenantId" AS target_tenant_id,
  CASE
    WHEN s.id IS NULL THEN 'missing_target'
    WHEN b."tenantId" <> s."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "Booking" b
LEFT JOIN "Service" s ON s.id = b."serviceId"
WHERE s.id IS NULL OR b."tenantId" <> s."tenantId";

-- Booking -> Location
SELECT
  'Booking->Location' AS relation_name,
  b.id AS row_id,
  b."tenantId" AS source_tenant_id,
  b."locationId" AS target_id,
  l."tenantId" AS target_tenant_id,
  CASE
    WHEN l.id IS NULL THEN 'missing_target'
    WHEN b."tenantId" <> l."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "Booking" b
LEFT JOIN "Location" l ON l.id = b."locationId"
WHERE l.id IS NULL OR b."tenantId" <> l."tenantId";

-- Booking -> Customer
SELECT
  'Booking->Customer' AS relation_name,
  b.id AS row_id,
  b."tenantId" AS source_tenant_id,
  b."customerId" AS target_id,
  c."tenantId" AS target_tenant_id,
  CASE
    WHEN c.id IS NULL THEN 'missing_target'
    WHEN b."tenantId" <> c."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "Booking" b
LEFT JOIN "Customer" c ON c.id = b."customerId"
WHERE c.id IS NULL OR b."tenantId" <> c."tenantId";

-- =========================================================
-- BookingHold -> Staff
-- =========================================================
SELECT
  'BookingHold->Staff' AS relation_name,
  h.id AS row_id,
  h."tenantId" AS source_tenant_id,
  h."staffId" AS target_id,
  s."tenantId" AS target_tenant_id,
  CASE
    WHEN s.id IS NULL THEN 'missing_target'
    WHEN h."tenantId" <> s."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "BookingHold" h
LEFT JOIN "Staff" s ON s.id = h."staffId"
WHERE s.id IS NULL OR h."tenantId" <> s."tenantId";

-- BookingHold -> Service
SELECT
  'BookingHold->Service' AS relation_name,
  h.id AS row_id,
  h."tenantId" AS source_tenant_id,
  h."serviceId" AS target_id,
  s."tenantId" AS target_tenant_id,
  CASE
    WHEN s.id IS NULL THEN 'missing_target'
    WHEN h."tenantId" <> s."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "BookingHold" h
LEFT JOIN "Service" s ON s.id = h."serviceId"
WHERE s.id IS NULL OR h."tenantId" <> s."tenantId";

-- BookingHold -> Location
SELECT
  'BookingHold->Location' AS relation_name,
  h.id AS row_id,
  h."tenantId" AS source_tenant_id,
  h."locationId" AS target_id,
  l."tenantId" AS target_tenant_id,
  CASE
    WHEN l.id IS NULL THEN 'missing_target'
    WHEN h."tenantId" <> l."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "BookingHold" h
LEFT JOIN "Location" l ON l.id = h."locationId"
WHERE l.id IS NULL OR h."tenantId" <> l."tenantId";

-- BookingHold -> Customer
SELECT
  'BookingHold->Customer' AS relation_name,
  h.id AS row_id,
  h."tenantId" AS source_tenant_id,
  h."customerId" AS target_id,
  c."tenantId" AS target_tenant_id,
  CASE
    WHEN c.id IS NULL THEN 'missing_target'
    WHEN h."tenantId" <> c."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "BookingHold" h
LEFT JOIN "Customer" c ON c.id = h."customerId"
WHERE c.id IS NULL OR h."tenantId" <> c."tenantId";

-- =========================================================
-- StaffService -> Staff / Service
-- =========================================================
SELECT
  'StaffService->Staff' AS relation_name,
  ss.id AS row_id,
  ss."tenantId" AS source_tenant_id,
  ss."staffId" AS target_id,
  s."tenantId" AS target_tenant_id,
  CASE
    WHEN s.id IS NULL THEN 'missing_target'
    WHEN ss."tenantId" <> s."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "StaffService" ss
LEFT JOIN "Staff" s ON s.id = ss."staffId"
WHERE s.id IS NULL OR ss."tenantId" <> s."tenantId";

SELECT
  'StaffService->Service' AS relation_name,
  ss.id AS row_id,
  ss."tenantId" AS source_tenant_id,
  ss."serviceId" AS target_id,
  s."tenantId" AS target_tenant_id,
  CASE
    WHEN s.id IS NULL THEN 'missing_target'
    WHEN ss."tenantId" <> s."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "StaffService" ss
LEFT JOIN "Service" s ON s.id = ss."serviceId"
WHERE s.id IS NULL OR ss."tenantId" <> s."tenantId";

-- =========================================================
-- Staff -> Location
-- =========================================================
SELECT
  'Staff->Location' AS relation_name,
  s.id AS row_id,
  s."tenantId" AS source_tenant_id,
  s."locationId" AS target_id,
  l."tenantId" AS target_tenant_id,
  CASE
    WHEN l.id IS NULL THEN 'missing_target'
    WHEN s."tenantId" <> l."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "Staff" s
LEFT JOIN "Location" l ON l.id = s."locationId"
WHERE l.id IS NULL OR s."tenantId" <> l."tenantId";

-- Service -> Location (locationId nullable)
SELECT
  'Service->Location' AS relation_name,
  s.id AS row_id,
  s."tenantId" AS source_tenant_id,
  s."locationId" AS target_id,
  l."tenantId" AS target_tenant_id,
  CASE
    WHEN l.id IS NULL THEN 'missing_target'
    WHEN s."tenantId" <> l."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "Service" s
LEFT JOIN "Location" l ON l.id = s."locationId"
WHERE s."locationId" IS NOT NULL
  AND (l.id IS NULL OR s."tenantId" <> l."tenantId");

-- =========================================================
-- WorkingHours / TimeOff -> Staff
-- =========================================================
SELECT
  'WorkingHours->Staff' AS relation_name,
  w.id AS row_id,
  w."tenantId" AS source_tenant_id,
  w."staffId" AS target_id,
  s."tenantId" AS target_tenant_id,
  CASE
    WHEN s.id IS NULL THEN 'missing_target'
    WHEN w."tenantId" <> s."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "WorkingHours" w
LEFT JOIN "Staff" s ON s.id = w."staffId"
WHERE s.id IS NULL OR w."tenantId" <> s."tenantId";

SELECT
  'TimeOff->Staff' AS relation_name,
  t.id AS row_id,
  t."tenantId" AS source_tenant_id,
  t."staffId" AS target_id,
  s."tenantId" AS target_tenant_id,
  CASE
    WHEN s.id IS NULL THEN 'missing_target'
    WHEN t."tenantId" <> s."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "TimeOff" t
LEFT JOIN "Staff" s ON s.id = t."staffId"
WHERE s.id IS NULL OR t."tenantId" <> s."tenantId";

-- =========================================================
-- RefreshSession -> User
-- =========================================================
SELECT
  'RefreshSession->User' AS relation_name,
  rs.id AS row_id,
  rs."tenantId" AS source_tenant_id,
  rs."userId" AS target_id,
  u."tenantId" AS target_tenant_id,
  CASE
    WHEN u.id IS NULL THEN 'missing_target'
    WHEN rs."tenantId" <> u."tenantId" THEN 'tenant_mismatch'
    ELSE 'ok'
  END AS issue
FROM "RefreshSession" rs
LEFT JOIN "User" u ON u.id = rs."userId"
WHERE u.id IS NULL OR rs."tenantId" <> u."tenantId";

