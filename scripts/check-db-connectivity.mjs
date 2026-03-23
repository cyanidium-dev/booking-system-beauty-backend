import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

try {
  await prisma.$queryRaw`SELECT 1`;
  console.log('DB connectivity check: OK');
} catch (error) {
  console.error('DB connectivity check: FAILED');
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

