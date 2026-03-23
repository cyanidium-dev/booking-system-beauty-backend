# Tenant-safe relations migration plan

This project now uses composite tenant-aware relations in Prisma (`tenantId + foreignId`) to prevent cross-tenant FK linking at database level.

## Why this change

Application-level checks are not enough for SaaS isolation. Composite foreign keys ensure a record can only reference entities from the same tenant.

## What changed in schema

- Added composite unique keys on reference targets:
  - `User(tenantId, id)`
  - `Location(tenantId, id)`
  - `Staff(tenantId, id)`
  - `Service(tenantId, id)`
  - `Customer(tenantId, id)`
- Updated relations to include `tenantId` in foreign key references, including:
  - `RefreshSession -> User`
  - `Staff -> Location`
  - `Service -> Location`
  - `StaffService -> Staff/Service`
  - `WorkingHours -> Staff`
  - `TimeOff -> Staff`
  - `Booking -> Location/Staff/Service/Customer`
  - `BookingHold -> Location/Staff/Service/Customer`

## Safe rollout sequence

1. **Pre-check data consistency**
   - Query for cross-tenant links (e.g. booking.tenantId != staff.tenantId).
   - Fix any invalid rows before constraints are added.
2. **Apply migration in staging**
   - Run Prisma migration and verify all constraints are created.
   - Run booking/auth regression tests.
3. **Deploy app code + migration together**
   - The API already writes tenant-consistent references.
4. **Monitor for FK violations**
   - Watch DB errors after deploy to detect legacy callers or scripts.

## Notes on backward compatibility

- Primary keys (`id`) are unchanged, so API contracts remain stable.
- Existing valid tenant-consistent data continues to work.
- Inconsistent legacy rows must be cleaned before migration can succeed.

