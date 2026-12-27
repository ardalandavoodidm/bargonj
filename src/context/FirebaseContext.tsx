import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import type { UserRole } from '../types/domain';
import {
  registerWithEmail,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  subscribeToAuthState,
  syncUserProfileAndResolveRole,
  type AuthenticatedUserProfile,
} from '../services/firebase/authService';
import {
  isFirebaseConfigured,
  testFirebaseConnection,
  type ConnectionProbeResult,
} from '../services/firebase/firebaseClient';

export type AppDataMode = 'demo' | 'production';

const APP_MODE_STORAGE_KEY = 'bargonj_app_mode_v1';

interface FirebaseContextValue {
  configured: boolean;
  appMode: AppDataMode;
  setAppMode: (mode: AppDataMode) => void;
  authReady: boolean;
  authUser: User | null;
  userProfile: AuthenticatedUserProfile | null;
  effectiveProductionRole: UserRole;
  authError: string | null;
  clearAuthError: () => void;
  connectionStatus: ConnectionProbeResult | null;
  isCheckingConnection: boolean;
  refreshConnection: () => Promise<ConnectionProbeResult>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  sendResetPasswordEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function loadInitialMode(): AppDataMode {
  try {
    const saved = window.localStorage.getItem(APP_MODE_STORAGE_KEY);
    return saved === 'production' && isFirebaseConfigured() ? 'production' : 'demo';
  } catch {
    return 'demo';
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseConfigured();
  const [appMode, setAppModeState] = useState<AppDataMode>(loadInitialMode);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<AuthenticatedUserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionProbeResult | null>(null);
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const setAppMode = useCallback((mode: AppDataMode) => {
    setAppModeState(mode);
    try {
      window.localStorage.setItem(APP_MODE_STORAGE_KEY, mode);
    } catch {
      // Storage unavailable; keep mode in memory
    }
  }, []);

  const refreshConnection = useCallback(async () => {
    setIsCheckingConnection(true);
    try {
      const result = await testFirebaseConnection();
      setConnectionStatus(result);
      return result;
    } finally {
      setIsCheckingConnection(false);
    }
  }, []);

  useEffect(() => {
    if (!configured) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = subscribeToAuthState(async (user) => {
      setAuthUser(user);
      setAuthError(null);
      if (!user) {
        setUserProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const profile = await syncUserProfileAndResolveRole(user);
        setUserProfile(profile);
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'در همگام‌سازی پروفایل کاربری با Firestore خطا رخ داد.'
        );
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [configured]);

  // Run connectivity check only when explicitly switching to Production mode or requested
  useEffect(() => {
    if (configured && appMode === 'production' && !connectionStatus) {
      void refreshConnection();
    }
  }, [configured, appMode, connectionStatus, refreshConnection]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
      setIsAuthModalOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ورود با گوگل ناموفق بود.';
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmail(email, password);
      setIsAuthModalOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ورود با ایمیل ناموفق بود.';
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      setAuthError(null);
      try {
        await registerWithEmail(email, password, displayName);
        setIsAuthModalOpen(false);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'ثبت‌نام ناموفق بود.';
        setAuthError(message);
        throw new Error(message);
      }
    },
    []
  );

  const sendResetPasswordEmail = useCallback(async (email: string) => {
    setAuthError(null);
    try {
      await requestPasswordReset(email);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ارسال ایمیل بازیابی رمز ناموفق بود.';
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOutUser();
    setUserProfile(null);
    setAuthUser(null);
    setAuthError(null);
  }, []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      configured,
      appMode,
      setAppMode,
      authReady,
      authUser,
      userProfile,
      effectiveProductionRole: userProfile?.role ?? 'employee',
      authError,
      clearAuthError: () => setAuthError(null),
      connectionStatus,
      isCheckingConnection,
      refreshConnection,
      loginWithGoogle,
      loginWithEmail,
      signUpWithEmail,
      sendResetPasswordEmail,
      logout,
      isAuthModalOpen,
      openAuthModal: () => setIsAuthModalOpen(true),
      closeAuthModal: () => setIsAuthModalOpen(false),
    }),
    [
      configured,
      appMode,
      setAppMode,
      authReady,
      authUser,
      userProfile,
      authError,
      connectionStatus,
      isCheckingConnection,
      refreshConnection,
      loginWithGoogle,
      loginWithEmail,
      signUpWithEmail,
      sendResetPasswordEmail,
      logout,
      isAuthModalOpen,
    ]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
