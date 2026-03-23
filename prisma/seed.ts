import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const tenantSlug = process.env.VERIFY_TENANT_SLUG ?? 'verify-tenant';
  const adminEmail = process.env.VERIFY_ADMIN_EMAIL ?? 'admin@verify.local';
  const adminPassword = process.env.VERIFY_ADMIN_PASSWORD ?? 'VerifyPass123!';
  const timezone = process.env.VERIFY_LOCATION_TIMEZONE ?? 'UTC';

  const tenant = await prisma.tenant.upsert({
    where: { slug: tenantSlug },
    update: { isActive: true, name: 'Verification Tenant' },
    create: { slug: tenantSlug, name: 'Verification Tenant', isActive: true },
  });

  const location =
    (await prisma.location.findFirst({
      where: { tenantId: tenant.id, name: 'Verification Location' },
    })) ??
    (await prisma.location.create({
      data: {
        tenantId: tenant.id,
        name: 'Verification Location',
        timezone,
      },
    }));

  const staff =
    (await prisma.staff.findFirst({
      where: { tenantId: tenant.id, firstName: 'Verify', lastName: 'Staff' },
    })) ??
    (await prisma.staff.create({
      data: {
        tenantId: tenant.id,
        locationId: location.id,
        firstName: 'Verify',
        lastName: 'Staff',
      },
    }));

  const service =
    (await prisma.service.findFirst({
      where: { tenantId: tenant.id, name: 'Verification Service' },
    })) ??
    (await prisma.service.create({
      data: {
        tenantId: tenant.id,
        locationId: location.id,
        name: 'Verification Service',
        durationMinutes: 30,
        priceMinor: 1000,
      },
    }));

  await prisma.staffService.upsert({
    where: {
      tenantId_staffId_serviceId: {
        tenantId: tenant.id,
        staffId: staff.id,
        serviceId: service.id,
      },
    },
    update: {},
    create: {
      tenantId: tenant.id,
      staffId: staff.id,
      serviceId: service.id,
    },
  });

  const customer =
    (await prisma.customer.findFirst({
      where: { tenantId: tenant.id, email: 'customer@verify.local' },
    })) ??
    (await prisma.customer.create({
      data: {
        tenantId: tenant.id,
        firstName: 'Verify',
        lastName: 'Customer',
        email: 'customer@verify.local',
      },
    }));

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: adminEmail.toLowerCase(),
      },
    },
    update: {
      passwordHash,
      role: UserRole.TENANT_ADMIN,
      isActive: true,
    },
    create: {
      tenantId: tenant.id,
      email: adminEmail.toLowerCase(),
      passwordHash,
      role: UserRole.TENANT_ADMIN,
      isActive: true,
    },
  });

  console.log('Verification seed complete.');
  console.log(
    JSON.stringify(
      {
        tenantSlug,
        adminEmail: adminEmail.toLowerCase(),
        adminPassword,
        locationId: location.id,
        staffId: staff.id,
        serviceId: service.id,
        customerId: customer.id,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

