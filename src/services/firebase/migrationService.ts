import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { ContentStoreState } from '../../types/domain';
import {
  stripUndefinedDeep,
  validateLearningMaterialForFirestore,
  validateProductForFirestore,
  validateQuestionForFirestore,
  type RecordValidationIssue,
} from '../../utils/firebaseValidation';
import { getFirebaseDb } from './firebaseClient';
import { OperationType, handleFirestoreError } from './firestoreErrors';

export interface MigrationCollectionSummary {
  collection: string;
  attempted: number;
  written: number;
  skipped: number;
  errors: number;
}

export interface MigrationReport {
  id: string;
  dryRun: boolean;
  overwriteExisting: boolean;
  executedByUid: string;
  executedAtIso: string;
  totalAttempted: number;
  totalWritten: number;
  totalSkipped: number;
  totalErrors: number;
  validationIssues: RecordValidationIssue[];
  collections: MigrationCollectionSummary[];
  notes: string[];
}

export interface MigrationOptions {
  dryRun: boolean;
  overwriteExisting: boolean;
  actorUid: string;
  includeSettings?: boolean;
  includeCompetitions?: boolean;
  onProgress?: (label: string) => void;
}

/**
 * Validates demo records BEFORE touching Firestore.
 */
export function validateDemoStoreForMigration(store: ContentStoreState): RecordValidationIssue[] {
  const issues: RecordValidationIssue[] = [];
  for (const product of store.products) {
    issues.push(...validateProductForFirestore(product));
  }
  for (const question of store.questions) {
    issues.push(...validateQuestionForFirestore(question));
  }
  for (const material of store.learningMaterials) {
    issues.push(...validateLearningMaterialForFirestore(material));
  }
  return issues;
}

/**
 * Safe, idempotent, explicitly-confirmed Demo -> Firestore importer.
 * - Never runs automatically.
 * - Supports dry-run validation.
 * - Tags every imported record with isDemoContent/isDemoData: true.
 * - Skips already-existing documents unless overwriteExisting is explicitly true.
 * - Persists an immutable audit report to /migrationReports/{id}.
 */
export async function runDemoToFirestoreMigration(
  store: ContentStoreState,
  options: MigrationOptions
): Promise<MigrationReport> {
  const reportId = `mig-${Date.now().toString(36)}`;
  const validationIssues = validateDemoStoreForMigration(store);
  const collections: MigrationCollectionSummary[] = [];
  const notes: string[] = [];

  if (options.dryRun) {
    const items: Array<[string, number]> = [
      ['productCategories', store.categories.length],
      ['products', store.products.length],
      ['questions', store.questions.length],
      ['learningMaterials', store.learningMaterials.length],
    ];
    if (options.includeCompetitions) {
      items.push(
        ['competitions', store.competitionStore.competitions.length],
        ['campaigns', store.competitionStore.campaigns.length],
        ['teams', store.competitionStore.teams.length]
      );
    }
    if (options.includeSettings) {
      items.push(['systemSettings', 2]);
    }
    for (const [col, count] of items) {
      collections.push({ collection: col, attempted: count, written: 0, skipped: 0, errors: 0 });
    }
    notes.push('حالت پیش‌بررسی (Dry Run): هیچ داده‌ای در Firestore نوشته نشد.');
    const totalAttempted = collections.reduce((s, c) => s + c.attempted, 0);
    return {
      id: reportId,
      dryRun: true,
      overwriteExisting: options.overwriteExisting,
      executedByUid: options.actorUid,
      executedAtIso: new Date().toISOString(),
      totalAttempted,
      totalWritten: 0,
      totalSkipped: 0,
      totalErrors: validationIssues.length,
      validationIssues,
      collections,
      notes,
    };
  }

  const db = getFirebaseDb();

  const migrateBatch = async (
    colName: string,
    records: Array<{ id: string; data: Record<string, unknown> }>
  ) => {
    const summary: MigrationCollectionSummary = {
      collection: colName,
      attempted: records.length,
      written: 0,
      skipped: 0,
      errors: 0,
    };
    options.onProgress?.(`در حال انتقال ${colName}...`);

    for (const rec of records) {
      const ref = doc(db, colName, rec.id);
      try {
        if (!options.overwriteExisting) {
          const existing = await getDoc(ref);
          if (existing.exists()) {
            summary.skipped += 1;
            continue;
          }
        }
        await setDoc(ref, stripUndefinedDeep(rec.data), { merge: options.overwriteExisting });
        summary.written += 1;
      } catch (err) {
        summary.errors += 1;
        notes.push(
          `خطا در ${colName}/${rec.id}: ${err instanceof Error ? err.message : 'خطای نامشخص'}`
        );
      }
    }
    collections.push(summary);
  };

  await migrateBatch(
    'productCategories',
    store.categories.map((cat) => ({
      id: cat.id,
      data: {
        ...cat,
        isDemoContent: true,
        updatedAt: serverTimestamp(),
      },
    }))
  );

  await migrateBatch(
    'products',
    store.products.map((prod) => ({
      id: prod.id,
      data: {
        ...prod,
        isDemoContent: true,
        version: Math.max(1, prod.version ?? 1),
        authorUid: options.actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    }))
  );

  await migrateBatch(
    'questions',
    store.questions.map((q) => ({
      id: q.id,
      data: {
        ...q,
        isDemoContent: true,
        version: Math.max(1, q.version ?? 1),
        authorUid: options.actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    }))
  );

  await migrateBatch(
    'learningMaterials',
    store.learningMaterials.map((mat) => ({
      id: mat.id,
      data: {
        ...mat,
        isDemoContent: true,
        version: Math.max(1, mat.version ?? 1),
        authorUid: options.actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    }))
  );

  if (options.includeCompetitions) {
    await migrateBatch(
      'competitions',
      store.competitionStore.competitions.map((comp) => ({
        id: comp.id,
        data: { ...comp, isDemoData: true, updatedAt: serverTimestamp() },
      }))
    );
    await migrateBatch(
      'campaigns',
      store.competitionStore.campaigns.map((camp) => ({
        id: camp.id,
        data: { ...camp, isDemoData: true, updatedAt: serverTimestamp() },
      }))
    );
    await migrateBatch(
      'teams',
      store.competitionStore.teams.map((team) => ({
        id: team.id,
        data: { ...team, isDemoTeam: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
      }))
    );
  }

  if (options.includeSettings) {
    await migrateBatch('systemSettings', [
      {
        id: 'gamification',
        data: {
          ...store.gamificationConfig,
          isDemoConfig: true,
          updatedAt: serverTimestamp(),
        },
      },
      {
        id: 'governance',
        data: {
          requireSourceVerification: store.requireSourceVerification,
          updatedAt: serverTimestamp(),
        },
      },
    ]);
  }

  const totalAttempted = collections.reduce((s, c) => s + c.attempted, 0);
  const totalWritten = collections.reduce((s, c) => s + c.written, 0);
  const totalSkipped = collections.reduce((s, c) => s + c.skipped, 0);
  const totalErrors = collections.reduce((s, c) => s + c.errors, 0);

  const report: MigrationReport = {
    id: reportId,
    dryRun: false,
    overwriteExisting: options.overwriteExisting,
    executedByUid: options.actorUid,
    executedAtIso: new Date().toISOString(),
    totalAttempted,
    totalWritten,
    totalSkipped,
    totalErrors,
    validationIssues,
    collections,
    notes,
  };

  try {
    await setDoc(doc(db, 'migrationReports', reportId), {
      id: reportId,
      executedByUid: options.actorUid,
      dryRun: false,
      totalAttempted,
      totalWritten,
      totalSkipped,
      totalErrors,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `migrationReports/${reportId}`);
  }

  return report;
}
