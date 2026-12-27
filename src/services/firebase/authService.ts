import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import type { UserRole } from '../../types/domain';
import { mapAuthErrorToPersian } from '../../utils/firebaseValidation';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from './firebaseClient';
import { OperationType, handleFirestoreError } from './firestoreErrors';

export interface AuthenticatedUserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  emailVerified: boolean;
  role: UserRole;
  departmentLabel?: string;
  roleTitle?: string;
  isAdminDocPresent: boolean;
}

// Hardcoded bootstrap admin email removed in Phase 2.
// Admin access is resolved strictly from server-side DB records (/admins/{uid} or PostgreSQL).

function extractAuthErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code);
  }
  return undefined;
}

export function subscribeToAuthState(callback: (user: User | null) => void): () => void {
  if (!isFirebaseConfigured()) {
    callback(null);
    return () => {};
  }
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthErrorToPersian(extractAuthErrorCode(error)));
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  try {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    return result.user;
  } catch (error) {
    throw new Error(mapAuthErrorToPersian(extractAuthErrorCode(error)));
  }
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  const auth = getFirebaseAuth();
  try {
    const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(result.user, { displayName: displayName.trim() });
    }
    return result.user;
  } catch (error) {
    throw new Error(mapAuthErrorToPersian(extractAuthErrorCode(error)));
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    throw new Error(mapAuthErrorToPersian(extractAuthErrorCode(error)));
  }
}

export async function signOutUser(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const auth = getFirebaseAuth();
  await signOut(auth);
}

/**
 * Ensures the signed-in user has a public non-PII profile (/users/{uid})
 * and isolated private PII record (/users/{uid}/private/info).
 * Never allows client-side privilege escalation; role is strictly verified
 * against /admins/{uid} and server-side stored profile role.
 */
export async function syncUserProfileAndResolveRole(
  user: User
): Promise<AuthenticatedUserProfile> {
  const db = getFirebaseDb();
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  const adminRef = doc(db, 'admins', user.uid);

  let isAdminDocPresent = false;
  try {
    const adminSnap = await getDoc(adminRef);
    isAdminDocPresent = adminSnap.exists();
  } catch {
    isAdminDocPresent = false;
  }

  let effectiveRole: UserRole = isAdminDocPresent ? 'admin' : 'employee';
  let displayName = user.displayName || user.email?.split('@')[0] || 'کاربر سولیکو';
  let departmentLabel: string | undefined;
  let roleTitle: string | undefined;

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      // Self-created profiles MUST default to 'employee' unless DB-backed /admins/{uid} exists
      const initialRole: UserRole = isAdminDocPresent ? 'admin' : 'employee';
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        role: initialRole,
        avatarUrl: user.photoURL || '',
        isDemoRecord: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      effectiveRole = initialRole;
    } else {
      const data = snap.data();
      displayName = typeof data.displayName === 'string' && data.displayName ? data.displayName : displayName;
      departmentLabel = typeof data.departmentLabel === 'string' ? data.departmentLabel : undefined;
      roleTitle = typeof data.roleTitle === 'string' ? data.roleTitle : undefined;
      if (isAdminDocPresent) {
        effectiveRole = 'admin';
      } else if (data.role === 'content_manager') {
        effectiveRole = 'content_manager';
      } else {
        effectiveRole = 'employee';
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  if (user.email) {
    try {
      await setDoc(
        privateRef,
        {
          uid: user.uid,
          email: user.email,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // Private PII sync should never break login if partially restricted
    }
  }

  return {
    uid: user.uid,
    displayName,
    email: user.email || '',
    photoURL: user.photoURL || '',
    emailVerified: Boolean(user.emailVerified),
    role: effectiveRole,
    departmentLabel,
    roleTitle,
    isAdminDocPresent,
  };
}
