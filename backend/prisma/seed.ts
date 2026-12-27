import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const allowOverride = process.env.ALLOW_INSECURE_DEV_SEED === 'true';

  if (nodeEnv === 'production' && !allowOverride) {
    throw new Error(
      'Refusing to run seed script in production. Use scripts/migrate-firebase-to-postgres.ts for real organizational data.',
    );
  }

  const categories = [
    { slug: 'dairy', nameFa: 'لبنیات', nameEn: 'Dairy', sortOrder: 1 },
    { slug: 'meat', nameFa: 'فرآورده‌های گوشتی', nameEn: 'Meat Products', sortOrder: 2 },
    { slug: 'beverages', nameFa: 'نوشیدنی‌ها', nameEn: 'Beverages', sortOrder: 3 },
    { slug: 'bakery', nameFa: 'نان و شیرینی', nameEn: 'Bakery', sortOrder: 4 },
  ];

  for (const cat of categories) {
    await prisma.productCategory.upsert({
      where: { slug: cat.slug },
      update: { nameFa: cat.nameFa, nameEn: cat.nameEn, sortOrder: cat.sortOrder },
      create: cat,
    });
  }

  await prisma.systemSetting.upsert({
    where: { key: 'platform.version' },
    update: { value: { phase: 1, apiVersion: 'v1' } },
    create: { key: 'platform.version', value: { phase: 1, apiVersion: 'v1' } },
  });

  console.log(`Seed completed for environment: ${nodeEnv}`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
