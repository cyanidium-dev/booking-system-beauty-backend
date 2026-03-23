import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { DateTime } from 'luxon';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

type AuthHeaders = { Authorization: string };

describe('Booking Core (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    const configService = app.get(ConfigService);
    void configService;
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  it('creates booking hold successfully', async () => {
    const fx = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-hold-ok',
      adminEmail: 'admin1@example.com',
    });
    const auth = await loginAs(app, fx.tenantSlug, fx.adminEmail, 'Passw0rd!');

    const res = await request(app.getHttpServer())
      .post('/api/bookings/holds')
      .set(auth)
      .send({
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: fx.serviceId,
        customerId: fx.customerId,
        startsAt: fx.slotStart.toISOString(),
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('ACTIVE');
    expect(res.body.tenantId).toBe(fx.tenantId);
  });

  it('does not confirm an expired hold', async () => {
    const fx = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-expired-hold',
      adminEmail: 'admin2@example.com',
    });
    const auth = await loginAs(app, fx.tenantSlug, fx.adminEmail, 'Passw0rd!');

    const holdRes = await request(app.getHttpServer())
      .post('/api/bookings/holds')
      .set(auth)
      .send({
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: fx.serviceId,
        customerId: fx.customerId,
        startsAt: fx.slotStart.toISOString(),
      });
    expect(holdRes.status).toBe(201);

    await prisma.bookingHold.update({
      where: { id: holdRes.body.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const confirmRes = await request(app.getHttpServer())
      .post(`/api/bookings/holds/${holdRes.body.id}/confirm`)
      .set(auth)
      .send();

    expect(confirmRes.status).toBe(409);
  });

  it('confirms hold and creates booking', async () => {
    const fx = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-confirm-ok',
      adminEmail: 'admin3@example.com',
    });
    const auth = await loginAs(app, fx.tenantSlug, fx.adminEmail, 'Passw0rd!');

    const holdRes = await request(app.getHttpServer())
      .post('/api/bookings/holds')
      .set(auth)
      .send({
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: fx.serviceId,
        customerId: fx.customerId,
        startsAt: fx.slotStart.toISOString(),
      });
    expect(holdRes.status).toBe(201);

    const confirmRes = await request(app.getHttpServer())
      .post(`/api/bookings/holds/${holdRes.body.id}/confirm`)
      .set(auth)
      .send();

    expect(confirmRes.status).toBe(201);
    expect(confirmRes.body.status).toBe('CONFIRMED');
  });

  it('prevents second confirm when booking conflict exists', async () => {
    const fx = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-conflict',
      adminEmail: 'admin4@example.com',
    });
    const auth = await loginAs(app, fx.tenantSlug, fx.adminEmail, 'Passw0rd!');

    const hold1 = await request(app.getHttpServer())
      .post('/api/bookings/holds')
      .set(auth)
      .send({
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: fx.serviceId,
        customerId: fx.customerId,
        startsAt: fx.slotStart.toISOString(),
      });
    expect(hold1.status).toBe(201);

    const hold2 = await prisma.bookingHold.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: fx.serviceId,
        customerId: fx.customerId,
        startsAt: fx.slotStart,
        endsAt: new Date(fx.slotStart.getTime() + 30 * 60_000),
        expiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });

    const confirm1 = await request(app.getHttpServer())
      .post(`/api/bookings/holds/${hold1.body.id}/confirm`)
      .set(auth)
      .send();
    expect(confirm1.status).toBe(201);

    const confirm2 = await request(app.getHttpServer())
      .post(`/api/bookings/holds/${hold2.id}/confirm`)
      .set(auth)
      .send();
    expect(confirm2.status).toBe(409);
  });

  it('rejects cross-tenant entity reference on hold creation', async () => {
    const left = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-left',
      adminEmail: 'admin-left@example.com',
    });
    const right = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-right',
      adminEmail: 'admin-right@example.com',
    });
    const auth = await loginAs(app, left.tenantSlug, left.adminEmail, 'Passw0rd!');

    const res = await request(app.getHttpServer())
      .post('/api/bookings/holds')
      .set(auth)
      .send({
        locationId: left.locationId,
        staffId: left.staffId,
        serviceId: left.serviceId,
        customerId: right.customerId,
        startsAt: left.slotStart.toISOString(),
      });

    expect(res.status).toBe(404);
  });

  it('rejects invalid staff-service pair', async () => {
    const fx = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-invalid-pair',
      adminEmail: 'admin5@example.com',
    });
    const auth = await loginAs(app, fx.tenantSlug, fx.adminEmail, 'Passw0rd!');

    const otherService = await prisma.service.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        name: 'No mapping service',
        durationMinutes: 30,
        priceMinor: 1000,
      },
    });

    const res = await request(app.getHttpServer())
      .post('/api/bookings/holds')
      .set(auth)
      .send({
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: otherService.id,
        customerId: fx.customerId,
        startsAt: fx.slotStart.toISOString(),
      });

    expect(res.status).toBe(400);
  });

  it('blocks staff role from admin CRUD endpoint', async () => {
    const fx = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-rbac',
      adminEmail: 'admin6@example.com',
      staffEmail: 'staff-user@example.com',
    });
    const staffAuth = await loginAs(app, fx.tenantSlug, fx.staffEmail, 'Passw0rd!');

    const res = await request(app.getHttpServer())
      .post('/api/locations')
      .set(staffAuth)
      .send({
        name: 'Forbidden Location',
        timezone: 'UTC',
      });

    expect(res.status).toBe(403);
  });

  it('availability excludes active bookings and active non-expired holds', async () => {
    const fx = await createTenantFixture(prisma, {
      tenantSlug: 'tenant-availability',
      adminEmail: 'admin7@example.com',
    });
    const auth = await loginAs(app, fx.tenantSlug, fx.adminEmail, 'Passw0rd!');

    await prisma.booking.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: fx.serviceId,
        customerId: fx.customerId,
        startsAt: fx.slotStart,
        endsAt: new Date(fx.slotStart.getTime() + 30 * 60_000),
      },
    });
    await prisma.bookingHold.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: fx.serviceId,
        customerId: fx.customerId,
        startsAt: fx.nextSlotStart,
        endsAt: new Date(fx.nextSlotStart.getTime() + 30 * 60_000),
        expiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });

    const res = await request(app.getHttpServer())
      .get('/api/bookings/availability')
      .set(auth)
      .query({
        locationId: fx.locationId,
        staffId: fx.staffId,
        serviceId: fx.serviceId,
        date: fx.localDate,
        stepMinutes: 30,
      });

    expect(res.status).toBe(200);
    const slots = res.body as string[];
    expect(slots).not.toContain(fx.slotStart.toISOString());
    expect(slots).not.toContain(fx.nextSlotStart.toISOString());
  });
});

async function loginAs(
  app: INestApplication,
  tenantSlug: string,
  email: string,
  password: string,
): Promise<AuthHeaders> {
  const res = await request(app.getHttpServer()).post('/api/auth/login').send({
    tenantSlug,
    email,
    password,
  });
  if (res.status !== 201) {
    throw new Error(`Login failed with status ${res.status}: ${JSON.stringify(res.body)}`);
  }

  return { Authorization: `Bearer ${res.body.accessToken}` };
}

async function createTenantFixture(
  prisma: PrismaService,
  opts: { tenantSlug: string; adminEmail: string; staffEmail?: string },
) {
  const tenant = await prisma.tenant.create({
    data: {
      slug: opts.tenantSlug,
      name: opts.tenantSlug,
    },
  });

  const location = await prisma.location.create({
    data: {
      tenantId: tenant.id,
      name: 'Main Location',
      timezone: 'UTC',
    },
  });

  const staff = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      firstName: 'John',
      lastName: 'Doe',
    },
  });

  const service = await prisma.service.create({
    data: {
      tenantId: tenant.id,
      locationId: location.id,
      name: 'Haircut',
      durationMinutes: 30,
      priceMinor: 2000,
    },
  });

  await prisma.staffService.create({
    data: {
      tenantId: tenant.id,
      staffId: staff.id,
      serviceId: service.id,
    },
  });

  const customer = await prisma.customer.create({
    data: {
      tenantId: tenant.id,
      firstName: 'Alice',
      lastName: 'Smith',
      email: `${opts.tenantSlug}-customer@example.com`,
    },
  });

  const passwordHash = await bcrypt.hash('Passw0rd!', 10);
  await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email: opts.adminEmail,
      passwordHash,
      role: UserRole.TENANT_ADMIN,
    },
  });
  if (opts.staffEmail) {
    await prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: opts.staffEmail,
        passwordHash,
        role: UserRole.STAFF,
      },
    });
  }

  const localDate = '2026-04-15';
  const dayOfWeek = DateTime.fromISO(localDate, { zone: 'UTC' }).weekday % 7;
  await prisma.workingHours.create({
    data: {
      tenantId: tenant.id,
      staffId: staff.id,
      dayOfWeek,
      startTime: '09:00',
      endTime: '13:00',
    },
  });

  const slotStart = DateTime.fromISO(`${localDate}T10:00:00`, { zone: 'UTC' }).toJSDate();
  const nextSlotStart = DateTime.fromISO(`${localDate}T10:30:00`, { zone: 'UTC' }).toJSDate();

  return {
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    adminEmail: opts.adminEmail,
    staffEmail: opts.staffEmail ?? '',
    locationId: location.id,
    staffId: staff.id,
    serviceId: service.id,
    customerId: customer.id,
    localDate,
    slotStart,
    nextSlotStart,
  };
}

async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.auditLog.deleteMany();
  await prisma.notificationLog.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.bookingHold.deleteMany();
  await prisma.timeOff.deleteMany();
  await prisma.workingHours.deleteMany();
  await prisma.staffService.deleteMany();
  await prisma.service.deleteMany();
  await prisma.staff.deleteMany();
  await prisma.location.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.refreshSession.deleteMany();
  await prisma.user.deleteMany();
  await prisma.tenant.deleteMany();
}

