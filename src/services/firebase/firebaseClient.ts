import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import appletConfig from '../../../firebase-applet-config.json';

export interface FirebaseResolvedConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
  measurementId?: string;
}

const resolvedConfig: FirebaseResolvedConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || appletConfig.apiKey || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || appletConfig.authDomain || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || appletConfig.projectId || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || appletConfig.storageBucket || '',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || appletConfig.messagingSenderId || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || appletConfig.appId || '',
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    appletConfig.firestoreDatabaseId ||
    '(default)',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || appletConfig.measurementId || '',
};

export function getFirebaseConfigSummary() {
  return {
    configured: isFirebaseConfigured(),
    projectId: resolvedConfig.projectId || 'تنظیم‌نشده',
    authDomain: resolvedConfig.authDomain || 'تنظیم‌نشده',
    storageBucket: resolvedConfig.storageBucket || 'تنظیم‌نشده',
    databaseId: resolvedConfig.firestoreDatabaseId || '(default)',
    source: import.meta.env.VITE_FIREBASE_PROJECT_ID
      ? 'متغیرهای محیطی (VITE_FIREBASE_*)'
      : 'پیکربندی متصل‌شده (firebase-applet-config.json)',
  };
}

export function isFirebaseConfigured(): boolean {
  return Boolean(
    resolvedConfig.apiKey &&
      resolvedConfig.projectId &&
      resolvedConfig.appId &&
      !resolvedConfig.apiKey.startsWith('YOUR_')
  );
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured()) {
    throw new Error('پیکربندی Firebase تکمیل نشده است.');
  }
  if (!appInstance) {
    appInstance =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            apiKey: resolvedConfig.apiKey,
            authDomain: resolvedConfig.authDomain,
            projectId: resolvedConfig.projectId,
            storageBucket: resolvedConfig.storageBucket,
            messagingSenderId: resolvedConfig.messagingSenderId,
            appId: resolvedConfig.appId,
            measurementId: resolvedConfig.measurementId || undefined,
          });
  }
  return appInstance;
}

export function getFirebaseAuth(): Auth {
  if (!authInstance) {
    authInstance = getAuth(getFirebaseApp());
  }
  return authInstance;
}

export function getFirebaseDb(): Firestore {
  if (!dbInstance) {
    const dbId = resolvedConfig.firestoreDatabaseId;
    dbInstance =
      dbId && dbId !== '(default)'
        ? getFirestore(getFirebaseApp(), dbId)
        : getFirestore(getFirebaseApp());
  }
  return dbInstance;
}

export function getFirebaseStorage(): FirebaseStorage {
  if (!storageInstance) {
    storageInstance = getStorage(getFirebaseApp());
  }
  return storageInstance;
}

export interface ConnectionProbeResult {
  ok: boolean;
  message: string;
  offline?: boolean;
  permissionDenied?: boolean;
}

/**
 * Verifies live reachability to Cloud Firestore without relying on local cache.
 */
export async function testFirebaseConnection(): Promise<ConnectionProbeResult> {
  if (!isFirebaseConfigured()) {
    return { ok: false, message: 'پیکربندی Firebase موجود نیست.' };
  }
  try {
    const db = getFirebaseDb();
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, message: 'اتصال زنده به Cloud Firestore برقرار است.' };
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
    const msg = err instanceof Error ? err.message : '';
    if (code === 'permission-denied') {
      // Server responded and enforced security rules (unauthenticated probe correctly denied)
      return {
        ok: true,
        permissionDenied: true,
        message: 'سرور Firestore در دسترس است (قوانین امنیتی فعال و منتظر ورود کاربر).',
      };
    }
    if (msg.toLowerCase().includes('offline') || code === 'unavailable') {
      return {
        ok: false,
        offline: true,
        message: 'دستگاه آفلاین است یا ارتباط با سرور Firestore برقرار نشد.',
      };
    }
    return {
      ok: false,
      message: msg || 'بررسی اتصال به Firestore ناموفق بود.',
    };
  }
}
