# Booking Engine Backend (NestJS)

Production-oriented modular monolith backend for a future multi-tenant booking SaaS.

## Tech Stack

- NestJS
- PostgreSQL
- Prisma ORM
- Redis
- BullMQ
- JWT auth (access + refresh)
- Swagger
- Docker / docker-compose

## Architecture

- **Modular monolith** with clear bounded modules (`auth`, `locations`, `staff`, `services`, `bookings`).
- **Multi-tenant by design**: all domain entities contain `tenantId` and application logic scopes queries by tenant.
- **Runtime booking logic**:
  - availability is computed dynamically from `WorkingHours + TimeOff + Bookings + active BookingHolds`
  - no permanent table of "available slots"
  - holds expire asynchronously through BullMQ jobs
- **Controllers are thin** and delegate business logic to services/domain-policy helpers.

## Project Structure

```text
prisma/
  schema.prisma
src/
  app.controller.ts
  app.module.ts
  main.ts
  config/
    configuration.ts
    env.validation.ts
  common/
    auth-user.interface.ts
    decorators/current-user.decorator.ts
    decorators/roles.decorator.ts
    guards/roles.guard.ts
    tenant-ownership.policy.ts
  prisma/
    prisma.module.ts
    prisma.service.ts
  redis/
    redis.module.ts
  auth/
    auth.module.ts
    auth.controller.ts
    auth.service.ts
    jwt-auth.guard.ts
    jwt.strategy.ts
    dto/
      login.dto.ts
      refresh-token.dto.ts
  locations/
    locations.module.ts
    locations.controller.ts
    locations.service.ts
    locations.repository.ts
    dto/create-location.dto.ts
  staff/
    staff.module.ts
    staff.controller.ts
    staff.service.ts
    staff.repository.ts
    dto/create-staff.dto.ts
  services/
    services.module.ts
    services.controller.ts
    services.service.ts
    services.repository.ts
    dto/create-service.dto.ts
  bookings/
    bookings.module.ts
    bookings.controller.ts
    bookings.service.ts
    availability.service.ts
    hold-expiration.processor.ts
    domain/booking-policy.ts
    dto/
      availability-query.dto.ts
      cancel-booking.dto.ts
      create-hold.dto.ts
```

## Prisma Models

Implemented:

- Tenant
- User
- Location
- Staff
- Service
- StaffService
- WorkingHours
- TimeOff
- Customer
- Booking
- BookingHold
- NotificationLog
- AuditLog

## Local Setup

1. Copy env template:

```bash
cp .env.example .env
```

2. Install dependencies:

```bash
npm install
```

3. Start PostgreSQL + Redis:

```bash
docker compose up -d postgres redis
```

4. Generate Prisma client:

```bash
npm run prisma:generate
```

5. Run migrations (create your first migration):

```bash
npm run prisma:migrate -- --name init
```

6. Start API:

```bash
npm run start:dev
```

7. Open Swagger:

- `http://localhost:3000/docs`

## Full Docker Run

```bash
docker compose up --build
```

## E2E Tests (Booking Core)

Implemented e2e suite:

- `test/booking-core.e2e-spec.ts`
- Jest config: `test/jest-e2e.json`
- Setup file: `test/setup-e2e.ts`

Covered scenarios:

- successful hold creation
- expired hold cannot be confirmed
- hold confirmation creates booking
- conflicting booking blocks second confirm
- cross-tenant reference rejection
- invalid staff-service pair rejection
- staff role cannot access admin CRUD
- availability excludes active bookings and non-expired holds

Required local test environment:

1. Start infrastructure:

```bash
docker compose up -d postgres redis
```

2. Ensure schema is applied:

```bash
npm run prisma:migrate -- --name init
```

3. Run tests:

```bash
npm run test:e2e
```

## API Highlights

- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/locations`, `POST /api/locations`
- `GET /api/staff`, `POST /api/staff`
- `GET /api/services`, `POST /api/services`
- `GET /api/bookings/availability`
- `POST /api/bookings/holds`
- `POST /api/bookings/holds/:holdId/confirm`
- `PATCH /api/bookings/:bookingId/cancel`

## RBAC Matrix (current)

- `PLATFORM_ADMIN`: full access (guard-level override)
- `TENANT_ADMIN`: tenant admin endpoints (`locations`, `staff`, `services`, `bookings`)
- `MANAGER`: booking operations (`bookings`)
- `STAFF`: no admin CRUD access by default
- unauthenticated/customer-equivalent: no admin access

## Notes for Productization

- Keep `tenantId` scoping mandatory in every repository query.
- Add transactions around complex write flows (already used for hold->booking confirm).
- Add idempotency keys and outbox/event delivery for external integrations.
- Add integration tests for booking overlap and hold-expiration edge cases.

## Refresh Session Security

- Refresh tokens are managed via `RefreshSession` records (not a single hash on user).
- Each refresh token contains `sid` (session id) and `jti`.
- On each refresh, previous session is revoked and a new refresh session/token is issued.
- Reuse/mismatch detection revokes all active sessions for the user as a safe fallback.
- Raw refresh tokens are never stored; only SHA-256 hashes are persisted.

## Final verification runbook

This runbook is the minimum one-shot path to get a real GO/NO-GO on a machine with PostgreSQL and Redis.

### 1) Prerequisites

- PostgreSQL reachable via `DATABASE_URL`
- Redis reachable via `REDIS_URL`
- Node.js + npm installed

### 2) Setup

```bash
cp .env.example .env
npm install
npm run prisma:generate
```

### 3) Verify DB connectivity

```bash
npm run db:check
```

Success criteria: output contains `DB connectivity check: OK`.

### 4) Pre-migration integrity check

```bash
npm run prisma:integrity:check
```

Success criteria: no rows indicating `missing_target` or `tenant_mismatch`.

### 5) Deploy migrations

```bash
npm run prisma:deploy
```

Success criteria: migration deploy completes without errors.

### 6) Post-migration integrity check

```bash
npm run prisma:integrity:check
```

Success criteria: still zero invalid rows.

### 7) Seed minimal verification data

```bash
npm run prisma:seed
```

This creates/updates:

- one tenant (`VERIFY_TENANT_SLUG`)
- one tenant admin user (`VERIFY_ADMIN_EMAIL`, `VERIFY_ADMIN_PASSWORD`)
- one location
- one staff
- one service
- one staff-service mapping
- one customer

### 8) Boot app

```bash
npm run start:dev
```

### 9) Smoke test prerequisites

Use seeded credentials from step 7 output:

- `tenantSlug`: `VERIFY_TENANT_SLUG`
- `email`: `VERIFY_ADMIN_EMAIL`
- `password`: `VERIFY_ADMIN_PASSWORD`
- IDs: `locationId`, `staffId`, `serviceId`, `customerId`

Then verify:

- auth: login / refresh / logout
- bookings: hold / confirm / cancel
- admin: create/list for locations, staff, services
