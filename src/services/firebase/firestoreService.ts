import {
  collection,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ActivityLogEntry,
  ContentStatus,
  LearningMaterial,
  Product,
  ProductCategory,
  Question,
  SoliCoinTransaction,
  UserRole,
} from '../../types/domain';
import { stripUndefinedDeep } from '../../utils/firebaseValidation';
import { getFirebaseDb } from './firebaseClient';
import { OperationType, handleFirestoreError } from './firestoreErrors';

const DEFAULT_PAGE_LIMIT = 100;

export interface LiveBackendSummary {
  categoriesCount: number;
  productsTotal: number;
  productsPublished: number;
  productsPending: number;
  questionsTotal: number;
  questionsPublished: number;
  materialsTotal: number;
  usersCount: number;
  activityLogsCount: number;
  fetchedAtIso: string;
}

export interface LiveUserRow {
  uid: string;
  displayName: string;
  role: UserRole;
  departmentLabel?: string;
  roleTitle?: string;
  isDemoRecord?: boolean;
}

export function subscribeProducts(
  isPrivileged: boolean,
  onData: (products: Product[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const base = collection(db, 'products');
  const q = isPrivileged
    ? query(base, orderBy('updatedAt', 'desc'), limit(DEFAULT_PAGE_LIMIT))
    : query(base, where('contentStatus', '==', 'Published'), limit(DEFAULT_PAGE_LIMIT));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
      onData(items);
    },
    (err) => {
      onError(err.message);
      try {
        handleFirestoreError(err, OperationType.LIST, 'products');
      } catch {
        // Error surfaced cleanly via onError callback
      }
    }
  );
}

export function subscribeQuestions(
  isPrivileged: boolean,
  onData: (questions: Question[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const base = collection(db, 'questions');
  const q = isPrivileged
    ? query(base, limit(DEFAULT_PAGE_LIMIT))
    : query(base, where('contentStatus', '==', 'Published'), limit(DEFAULT_PAGE_LIMIT));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as Question), id: d.id }));
      onData(items);
    },
    (err) => {
      onError(err.message);
      try {
        handleFirestoreError(err, OperationType.LIST, 'questions');
      } catch {
        // Error surfaced cleanly via onError callback
      }
    }
  );
}

export function subscribeCategories(
  onData: (categories: ProductCategory[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const q = query(collection(db, 'productCategories'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as ProductCategory),
        id: d.id as ProductCategory['id'],
      }));
      onData(items);
    },
    (err) => {
      onError(err.message);
    }
  );
}

export function subscribeLearningMaterials(
  isPrivileged: boolean,
  onData: (materials: LearningMaterial[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const base = collection(db, 'learningMaterials');
  const q = isPrivileged
    ? query(base, limit(DEFAULT_PAGE_LIMIT))
    : query(base, where('contentStatus', '==', 'Published'), limit(DEFAULT_PAGE_LIMIT));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as LearningMaterial), id: d.id }));
      onData(items);
    },
    (err) => onError(err.message)
  );
}

export async function upsertProductInFirestore(
  product: Product,
  actorUid: string,
  versionSummary: string
): Promise<void> {
  const db = getFirebaseDb();
  const productRef = doc(db, 'products', product.id);
  const versionNumber = Math.max(1, product.version ?? 1);
  const payload = stripUndefinedDeep({
    ...product,
    authorUid: actorUid,
    version: versionNumber,
    updatedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });

  try {
    await setDoc(productRef, payload, { merge: true });
    await setDoc(doc(db, 'contentVersions', `prod-${product.id}-v${versionNumber}`), {
      id: `prod-${product.id}-v${versionNumber}`,
      entityType: 'product',
      entityId: product.id,
      version: versionNumber,
      statusAfter: product.contentStatus,
      summary: versionSummary.slice(0, 500),
      authorUid: actorUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function upsertQuestionInFirestore(
  question: Question,
  actorUid: string,
  versionSummary: string
): Promise<void> {
  const db = getFirebaseDb();
  const questionRef = doc(db, 'questions', question.id);
  const versionNumber = Math.max(1, question.version ?? 1);
  const payload = stripUndefinedDeep({
    ...question,
    authorUid: actorUid,
    version: versionNumber,
    updatedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });

  try {
    await setDoc(questionRef, payload, { merge: true });
    await setDoc(doc(db, 'contentVersions', `q-${question.id}-v${versionNumber}`), {
      id: `q-${question.id}-v${versionNumber}`,
      entityType: 'question',
      entityId: question.id,
      version: versionNumber,
      statusAfter: question.contentStatus,
      summary: versionSummary.slice(0, 500),
      authorUid: actorUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `questions/${question.id}`);
  }
}

export async function updateEntityStatusInFirestore(params: {
  collectionName: 'products' | 'questions' | 'learningMaterials';
  id: string;
  nextStatus: ContentStatus;
  version: number;
  actorUid: string;
  comment?: string;
}): Promise<void> {
  const db = getFirebaseDb();
  const targetRef = doc(db, params.collectionName, params.id);
  const updateBody: Record<string, unknown> = {
    contentStatus: params.nextStatus,
    version: params.version,
    updatedAt: serverTimestamp(),
  };
  if (params.comment !== undefined) {
    updateBody.reviewComment = params.comment;
  }
  try {
    await updateDoc(targetRef, updateBody);
    await appendActivityLogInFirestore({
      actorUid: params.actorUid,
      actorRole: 'admin',
      entityType: params.collectionName,
      entityId: params.id,
      action: params.nextStatus.toLowerCase().replace(/\s+/g, '_'),
      note: params.comment || `وضعیت به ${params.nextStatus} تغییر یافت.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${params.collectionName}/${params.id}`);
  }
}

export async function appendActivityLogInFirestore(params: {
  actorUid: string;
  actorRole: UserRole;
  entityType: string;
  entityId: string;
  action: string;
  note: string;
}): Promise<void> {
  const db = getFirebaseDb();
  const id = `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      id,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      entityType: params.entityType.slice(0, 60),
      entityId: params.entityId.slice(0, 128),
      action: params.action.slice(0, 60),
      note: params.note.slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activityLogs/${id}`);
  }
}

export async function fetchUserCoinTransactions(
  userId: string,
  maxItems = 50
): Promise<SoliCoinTransaction[]> {
  const db = getFirebaseDb();
  try {
    const q = query(
      collection(db, 'coinTransactions'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as SoliCoinTransaction), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'coinTransactions');
  }
}

export async function fetchLiveUsersList(maxItems = 50): Promise<LiveUserRow[]> {
  const db = getFirebaseDb();
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(maxItems)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: String(data.displayName || 'کاربر'),
        role: (data.role as UserRole) || 'employee',
        departmentLabel: typeof data.departmentLabel === 'string' ? data.departmentLabel : undefined,
        roleTitle: typeof data.roleTitle === 'string' ? data.roleTitle : undefined,
        isDemoRecord: Boolean(data.isDemoRecord),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserRoleByAdmin(params: {
  actorUid: string;
  targetUid: string;
  nextRole: UserRole;
}): Promise<void> {
  const db = getFirebaseDb();
  try {
    await updateDoc(doc(db, 'users', params.targetUid), {
      role: params.nextRole,
      updatedAt: serverTimestamp(),
    });
    if (params.nextRole === 'admin') {
      await setDoc(doc(db, 'admins', params.targetUid), {
        uid: params.targetUid,
        grantedBy: params.actorUid,
        grantedAt: serverTimestamp(),
      });
    }
    await appendActivityLogInFirestore({
      actorUid: params.actorUid,
      actorRole: 'admin',
      entityType: 'user_role',
      entityId: params.targetUid,
      action: 'role_changed',
      note: `نقش کاربر به ${params.nextRole} تغییر یافت.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.targetUid}`);
  }
}

export async function fetchLiveBackendSummary(): Promise<LiveBackendSummary> {
  const db = getFirebaseDb();
  try {
    const [
      categoriesCount,
      productsTotal,
      productsPublished,
      productsPending,
      questionsTotal,
      questionsPublished,
      materialsTotal,
      usersCount,
      activityLogsCount,
    ] = await Promise.all([
      getCountFromServer(collection(db, 'productCategories')),
      getCountFromServer(collection(db, 'products')),
      getCountFromServer(query(collection(db, 'products'), where('contentStatus', '==', 'Published'))),
      getCountFromServer(query(collection(db, 'products'), where('contentStatus', '==', 'Pending Review'))),
      getCountFromServer(collection(db, 'questions')),
      getCountFromServer(query(collection(db, 'questions'), where('contentStatus', '==', 'Published'))),
      getCountFromServer(collection(db, 'learningMaterials')),
      getCountFromServer(collection(db, 'users')),
      getCountFromServer(collection(db, 'activityLogs')),
    ]);

    return {
      categoriesCount: categoriesCount.data().count,
      productsTotal: productsTotal.data().count,
      productsPublished: productsPublished.data().count,
      productsPending: productsPending.data().count,
      questionsTotal: questionsTotal.data().count,
      questionsPublished: questionsPublished.data().count,
      materialsTotal: materialsTotal.data().count,
      usersCount: usersCount.data().count,
      activityLogsCount: activityLogsCount.data().count,
      fetchedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin-summary');
  }
}

export async function fetchRecentActivityLogs(maxItems = 30): Promise<ActivityLogEntry[]> {
  const db = getFirebaseDb();
  try {
    const snap = await getDocs(
      query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(maxItems))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        timestamp: typeof data.timestamp === 'string' ? data.timestamp : new Date().toLocaleDateString('fa-IR'),
        actorName: String(data.actorUid || 'سیستم'),
        actorRole: (data.actorRole as UserRole) || 'admin',
        entityType: (data.entityType as ActivityLogEntry['entityType']) || 'settings',
        entityId: String(data.entityId || ''),
        entityTitle: String(data.entityId || ''),
        action: (data.action as ActivityLogEntry['action']) || 'updated',
        note: String(data.note || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activityLogs');
  }
}
