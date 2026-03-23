-- Enforce database-level non-overlapping bookings per staff.
-- We use [) range semantics (inclusive start, exclusive end) so adjacent slots are allowed.
-- Constraint applies only to non-cancelled bookings.

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking"
ADD CONSTRAINT "booking_staff_time_no_overlap"
EXCLUDE USING gist (
  "staffId" WITH =,
  tstzrange("startsAt", "endsAt", '[)') WITH &&
)
WHERE ("status" <> 'CANCELLED');

