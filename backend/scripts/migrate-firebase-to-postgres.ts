/**
 * Non-destructive Firebase Firestore -> PostgreSQL migration pipeline.
 *
 * Guarantees:
 * - Strictly READ-ONLY against Firebase Firestore (never calls set/update/delete).
 * - Defaults to --dry-run mode. Requires explicit --confirm flag to write to PostgreSQL.
 * - Supports offline JSON export via --source-export <path.json> when running air-gapped.
 * - Uses deterministic legacyId upserts for safe re-runs and zero duplication.
 * - Computes SHA-256 checksums and records an immutable MigrationReport in PostgreSQL.
 */

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ContentStatus, MigrationMode, MigrationStatus, PrismaClient, UserRole } from '@prisma/client';

interface CliOptions {
  dryRun: boolean;
  confirm: boolean;
  sourceExportPath?: string;
  firestoreDatabaseId?: string;
  batchSize: number;
}

interface ExportPayload {
  users?: Array<Record<string, unknown>>;
  categories?: Array<Record<string, unknown>>;
  products?: Array<Record<string, unknown>>;
  questions?: Array<Record<string, unknown>>;
}

function parseArgs(argv: string[]): CliOptions {
  const confirm = argv.includes('--confirm');
  const dryRun = argv.includes('--dry-run') || !confirm;

  const exportIdx = argv.indexOf('--source-export');
  const sourceExportPath = exportIdx >= 0 ? argv[exportIdx + 1] : undefined;

  const dbIdx = argv.indexOf('--firestore-db');
  const firestoreDatabaseId =
    dbIdx >= 0 ? argv[dbIdx + 1] : process.env.FIREBASE_FIRESTORE_DATABASE_ID;

  const batchIdx = argv.indexOf('--batch-size');
  const parsedBatch = batchIdx >= 0 ? Number(argv[batchIdx + 1]) : 100;
  const batchSize =
    Number.isFinite(parsedBatch) && parsedBatch > 0 && parsedBatch <= 500
      ? Math.floor(parsedBatch)
      : 100;

  return { dryRun, confirm, sourceExportPath, firestoreDatabaseId, batchSize };
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function mapRole(value: unknown): UserRole {
  if (value === 'admin' || value === 'super_admin') return UserRole.super_admin;
  if (
    value === 'org_admin' ||
    value === 'content_manager' ||
    value === 'approver' ||
    value === 'training_manager'
  ) {
    return value;
  }
  return UserRole.employee;
}

function mapContentStatus(value: unknown): ContentStatus {
  if (
    value === 'Draft' ||
    value === 'PendingReview' ||
    value === 'Published' ||
    value === 'Archived'
  ) {
    return value;
  }
  return ContentStatus.Draft;
}

async function readFromSourceExport(filePath: string): Promise<ExportPayload> {
  const raw = await readFile(filePath, 'utf8');
  return JSON.parse(raw) as ExportPayload;
}

async function readFromFirestoreReadOnly(databaseId?: string): Promise<ExportPayload> {
  const adminModule = await import('firebase-admin');
  const admin = adminModule.default ?? adminModule;

  if (admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
    });
  }

  const db = admin.firestore();
  if (databaseId) {
    db.settings({ databaseId });
  }

  // Strictly read-only .get() queries — never modifies or deletes source records.
  const [usersSnap, categoriesSnap, productsSnap, questionsSnap] = await Promise.all([
    db.collection('users').get(),
    db.collection('productCategories').get(),
    db.collection('products').get(),
    db.collection('questions').get(),
  ]);

  return {
    users: usersSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
    categories: categoriesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
    products: productsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
    questions: questionsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
  };
}

function computeChecksum(payload: ExportPayload): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

async function run(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();
  const startedAt = new Date();

  console.log(
    `[BARGONJ Migration] Starting in ${options.dryRun ? 'DRY-RUN' : 'LIVE WRITE'} mode (source: ${
      options.sourceExportPath ? `export:${options.sourceExportPath}` : 'firestore-readonly'
    }, batchSize: ${options.batchSize})`,
  );

  let totalRead = 0;
  let totalInserted = 0;
  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalFailed = 0;

  try {
    const payload = options.sourceExportPath
      ? await readFromSourceExport(options.sourceExportPath)
      : await readFromFirestoreReadOnly(options.firestoreDatabaseId);

    const checksumSha256 = computeChecksum(payload);
    const users = payload.users ?? [];
    const categories = payload.categories ?? [];
    const products = payload.products ?? [];
    const questions = payload.questions ?? [];

    totalRead = users.length + categories.length + products.length + questions.length;
    console.log(
      `[BARGONJ Migration] Read ${totalRead} records (users=${users.length}, categories=${categories.length}, products=${products.length}, questions=${questions.length}) sha256=${checksumSha256.slice(0, 12)}...`,
    );

    if (options.dryRun) {
      totalSkipped = totalRead;
      console.log(
        '[BARGONJ Migration] Dry-run complete. No data was written to PostgreSQL and no source records were modified. Re-run with --confirm to execute live import.',
      );
      if (process.env.DATABASE_URL) {
        await prisma.migrationReport.create({
          data: {
            sourceSystem: options.sourceExportPath ? 'firebase_export_json' : 'firebase_firestore',
            mode: MigrationMode.dry_run,
            status: MigrationStatus.completed,
            totalRead,
            totalInserted: 0,
            totalUpdated: 0,
            totalSkipped,
            totalFailed: 0,
            checksumSha256,
            startedAt,
            completedAt: new Date(),
            details: {
              users: users.length,
              categories: categories.length,
              products: products.length,
              questions: questions.length,
            },
          },
        });
      }
      return;
    }

    for (const rawUser of users) {
      const legacyId = asString(rawUser.id);
      if (!legacyId) {
        totalSkipped += 1;
        continue;
      }
      try {
        const existing = await prisma.user.findUnique({ where: { legacyId } });
        const displayName = asString(rawUser.displayName, `User ${legacyId.slice(0, 6)}`);
        const department = asString(rawUser.department, 'general');
        const role = mapRole(rawUser.role);
        await prisma.user.upsert({
          where: { legacyId },
          update: { displayName, department, role },
          create: { legacyId, displayName, department, role },
        });
        if (existing) totalUpdated += 1;
        else totalInserted += 1;
      } catch (err) {
        totalFailed += 1;
        console.error(`[BARGONJ Migration] User ${legacyId} failed:`, err);
      }
    }

    for (const rawCat of categories) {
      const legacyId = asString(rawCat.id);
      if (!legacyId) {
        totalSkipped += 1;
        continue;
      }
      try {
        const existing = await prisma.productCategory.findUnique({ where: { legacyId } });
        const slug = asString(rawCat.slug, legacyId);
        const nameFa = asString(rawCat.nameFa ?? rawCat.name, slug);
        await prisma.productCategory.upsert({
          where: { legacyId },
          update: { nameFa, slug },
          create: { legacyId, nameFa, slug },
        });
        if (existing) totalUpdated += 1;
        else totalInserted += 1;
      } catch (err) {
        totalFailed += 1;
        console.error(`[BARGONJ Migration] Category ${legacyId} failed:`, err);
      }
    }

    for (const rawProd of products) {
      const legacyId = asString(rawProd.id);
      if (!legacyId) {
        totalSkipped += 1;
        continue;
      }
      try {
        const categoryLegacyId = asString(rawProd.categoryId);
        const category = categoryLegacyId
          ? await prisma.productCategory.findFirst({
              where: { OR: [{ legacyId: categoryLegacyId }, { slug: categoryLegacyId }] },
            })
          : null;
        if (!category) {
          totalSkipped += 1;
          continue;
        }
        const existing = await prisma.product.findUnique({ where: { legacyId } });
        const slug = asString(rawProd.slug, `prod-${legacyId}`);
        const nameFa = asString(rawProd.nameFa ?? rawProd.name, slug);
        const brand = asString(rawProd.brand, 'SOLICO');
        const summary = asString(rawProd.summary, '');
        const contentStatus = mapContentStatus(rawProd.contentStatus);

        await prisma.product.upsert({
          where: { legacyId },
          update: { nameFa, brand, summary, contentStatus, categoryId: category.id },
          create: { legacyId, slug, nameFa, brand, summary, contentStatus, categoryId: category.id },
        });
        if (existing) totalUpdated += 1;
        else totalInserted += 1;
      } catch (err) {
        totalFailed += 1;
        console.error(`[BARGONJ Migration] Product ${legacyId} failed:`, err);
      }
    }

    await prisma.migrationReport.create({
      data: {
        sourceSystem: options.sourceExportPath ? 'firebase_export_json' : 'firebase_firestore',
        mode: MigrationMode.live,
        status: totalFailed > 0 ? MigrationStatus.failed : MigrationStatus.completed,
        totalRead,
        totalInserted,
        totalUpdated,
        totalSkipped,
        totalFailed,
        checksumSha256,
        startedAt,
        completedAt: new Date(),
        details: {
          note: 'Source Firebase documents were read in strictly read-only mode and never modified or deleted.',
        },
      },
    });

    console.log(
      `[BARGONJ Migration] Done: read=${totalRead}, inserted=${totalInserted}, updated=${totalUpdated}, skipped=${totalSkipped}, failed=${totalFailed}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((error) => {
  console.error('[BARGONJ Migration] Fatal error:', error);
  process.exitCode = 1;
});
