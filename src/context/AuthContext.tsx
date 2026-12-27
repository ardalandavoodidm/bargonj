/**
 * Standalone Enterprise Authentication Context (NestJS /api/v1/auth/*).
 *
 * Security Guarantees:
 * - Stores short-lived access tokens strictly in JS memory (never localStorage / sessionStorage).
 * - Never falls back to Demo Mode when backend API is unreachable in Production.
 * - Clears all user state and triggers registered cache purge callbacks on logout or account switch.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { FRONTEND_ENV } from '../config/environment';
import {
  resolveIsolationFlags,
  type EmploymentStatus,
  type EnterprisePermission,
  type EnterpriseRole,
} from '../config/rbac';
import { bargonjApiClient, ApiClientError } from '../services/api/apiClient';

export interface EnterpriseAuthUser {
  id: string;
  employeeCode?: string | null;
  email?: string | null;
  displayName: string;
  role: EnterpriseRole;
  permissions: EnterprisePermission[];
  companyId?: string | null;
  branchId?: string | null;
  unitId?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  avatarUrl?: string | null;
  employmentStatus: EmploymentStatus;
  totpEnabled: boolean;
  onboardingCompletedAt?: string | null;
}

export interface ActiveSessionItem {
  id: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  lastRotatedAt: string;
  expiresAt: string;
}

export interface RegisterRequestPayload {
  email: string;
  employeeCode: string;
  displayName: string;
  phone?: string;
  department?: string;
  jobTitle?: string;
}

export interface LoginResult {
  ok: boolean;
  requiresTwoFactor?: boolean;
  twoFactorSetupRequired?: boolean;
  error?: string;
}

interface LoginResponsePayload {
  requiresTwoFactor: boolean;
  twoFactorSetupRequired?: boolean;
  accessToken?: string;
  expiresInSeconds?: number;
  user?: EnterpriseAuthUser;
  message?: string;
}

export interface EnterpriseAuthContextValue {
  isApiAuthMode: boolean;
  isProduction: boolean;
  isolation: ReturnType<typeof resolveIsolationFlags>;
  status: 'idle' | 'loading' | 'authenticated' | 'unauthenticated' | 'server_error';
  user: EnterpriseAuthUser | null;
  serverError: string | null;
  twoFactorSetupRequired: boolean;
  login: (identifier: string, password: string, totpCode?: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message: string; devResetToken?: string }>;
  resetPassword: (token: string, newPassword: string) => Promise<{ ok: boolean; message: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message: string }>;
  acceptInvite: (token: string, password: string) => Promise<{ ok: boolean; message: string }>;
  getRegistrationPolicy: () => Promise<{ allowDirectRegistration: boolean }>;
  submitRegistrationRequest: (
    payload: RegisterRequestPayload
  ) => Promise<{ ok: boolean; message: string }>;
  completeOnboarding: () => Promise<{ ok: boolean; message?: string }>;
  listSessions: () => Promise<ActiveSessionItem[]>;
  revokeSession: (sessionId: string) => Promise<{ ok: boolean; message?: string }>;
  logoutAll: () => Promise<void>;
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  registerCachePurgeHandler: (handler: () => void) => () => void;
}

const AuthContext = createContext<EnterpriseAuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const isolation = useMemo(
    () =>
      resolveIsolationFlags({
        isProduction: FRONTEND_ENV.isProduction,
        dataSource: FRONTEND_ENV.dataSource,
      }),
    []
  );
  const isApiAuthMode = isolation.requireServerAuth;

  const [status, setStatus] = useState<EnterpriseAuthContextValue['status']>(
    isApiAuthMode ? 'loading' : 'unauthenticated'
  );
  const [user, setUser] = useState<EnterpriseAuthUser | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [twoFactorSetupRequired, setTwoFactorSetupRequired] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const openAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setIsAuthModalOpen(false), []);

  const purgeHandlersRef = useRef<Set<() => void>>(new Set());
  const previousUserIdRef = useRef<string | null>(null);

  const runCachePurge = useCallback(() => {
    purgeHandlersRef.current.forEach((handler) => {
      try {
        handler();
      } catch {
        // Never allow a single cleanup listener to block session purge.
      }
    });
  }, []);

  const registerCachePurgeHandler = useCallback((handler: () => void) => {
    purgeHandlersRef.current.add(handler);
    return () => {
      purgeHandlersRef.current.delete(handler);
    };
  }, []);

  const clearClientSession = useCallback(
    (nextStatus: 'unauthenticated' | 'server_error', errorMessage: string | null = null) => {
      bargonjApiClient.setAccessToken(null);
      previousUserIdRef.current = null;
      setUser(null);
      setTwoFactorSetupRequired(false);
      setServerError(errorMessage);
      setStatus(nextStatus);
      runCachePurge();
    },
    [runCachePurge]
  );

  const refreshSession = useCallback(async (): Promise<boolean> => {
    if (!isApiAuthMode) return false;
    try {
      const refreshRes = await bargonjApiClient.post<{
        accessToken: string;
        expiresInSeconds: number;
      }>('/auth/refresh', {}, { retries: 0 });
      bargonjApiClient.setAccessToken(refreshRes.data.accessToken);

      const meRes = await bargonjApiClient.get<EnterpriseAuthUser>('/auth/me', { retries: 0 });
      if (previousUserIdRef.current && previousUserIdRef.current !== meRes.data.id) {
        runCachePurge();
      }
      previousUserIdRef.current = meRes.data.id;
      setUser(meRes.data);
      setServerError(null);
      setStatus('authenticated');
      return true;
    } catch (err) {
      if (err instanceof ApiClientError && (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT_ERROR' || err.statusCode >= 500)) {
        clearClientSession(
          'server_error',
          'ارتباط با سرور احراز هویت برقرار نشد. نمایش داده‌های نمایشی در حالت عملیاتی مجاز نیست.'
        );
      } else {
        clearClientSession('unauthenticated', null);
      }
      return false;
    }
  }, [clearClientSession, isApiAuthMode, runCachePurge]);

  useEffect(() => {
    if (!isApiAuthMode) return;
    void refreshSession();
  }, [isApiAuthMode, refreshSession]);

  const login = useCallback(
    async (identifier: string, password: string, totpCode?: string): Promise<LoginResult> => {
      setServerError(null);
      try {
        const res = await bargonjApiClient.post<LoginResponsePayload>(
          '/auth/login',
          { identifier: identifier.trim(), password, totpCode: totpCode?.trim() || undefined },
          { retries: 0 }
        );
        if (res.data.requiresTwoFactor) {
          return { ok: false, requiresTwoFactor: true, error: res.data.message };
        }
        if (!res.data.accessToken || !res.data.user) {
          return { ok: false, error: 'پاسخ ورود از سرور ناقص است.' };
        }

        if (previousUserIdRef.current && previousUserIdRef.current !== res.data.user.id) {
          runCachePurge();
        }
        bargonjApiClient.setAccessToken(res.data.accessToken);
        previousUserIdRef.current = res.data.user.id;
        setUser(res.data.user);
        setTwoFactorSetupRequired(Boolean(res.data.twoFactorSetupRequired));
        setStatus('authenticated');
        return {
          ok: true,
          twoFactorSetupRequired: Boolean(res.data.twoFactorSetupRequired),
        };
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT_ERROR') {
            setStatus('server_error');
            setServerError(err.message);
          }
          return { ok: false, error: err.message };
        }
        return { ok: false, error: 'ورود به حساب کاربری با خطا مواجه شد.' };
      }
    },
    [runCachePurge]
  );

  const logout = useCallback(async () => {
    if (isApiAuthMode) {
      try {
        await bargonjApiClient.post('/auth/logout', {}, { retries: 0 });
      } catch {
        // Proceed with full local purge even if server logout call fails.
      }
    }
    clearClientSession('unauthenticated', null);
  }, [clearClientSession, isApiAuthMode]);

  const requestPasswordReset = useCallback(async (email: string) => {
    try {
      const res = await bargonjApiClient.post<{
        accepted: boolean;
        message: string;
        devResetToken?: string;
      }>(
        '/auth/password/forgot',
        { email: email.trim() },
        { retries: 0 }
      );
      if (!res.data?.accepted) {
        return { ok: false, message: 'درخواست بازیابی توسط سرور پذیرفته نشد.' };
      }
      return {
        ok: true,
        message: res.data.message,
        devResetToken: res.data.devResetToken,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof ApiClientError ? err.message : 'ارسال درخواست بازیابی انجام نشد.',
      };
    }
  }, []);

  const resetPassword = useCallback(async (token: string, newPassword: string) => {
    try {
      await bargonjApiClient.post<{ reset: boolean }>(
        '/auth/password/reset',
        { token: token.trim(), newPassword },
        { retries: 0 }
      );
      return {
        ok: true,
        message: 'رمز عبور با موفقیت تغییر کرد و نشست‌های قبلی لغو شدند. اکنون وارد شوید.',
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof ApiClientError
            ? err.message
            : 'بازیابی رمز عبور ناموفق بود. توکن یا سیاست رمز را بررسی کنید.',
      };
    }
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    try {
      await bargonjApiClient.post<{ changed: boolean }>(
        '/auth/password/change',
        { currentPassword, newPassword },
        { retries: 0 }
      );
      clearClientSession('unauthenticated', null);
      return {
        ok: true,
        message: 'رمز عبور تغییر کرد. لطفاً مجدداً وارد شوید.',
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof ApiClientError ? err.message : 'تغییر رمز عبور ناموفق بود.',
      };
    }
  }, [clearClientSession]);

  const acceptInvite = useCallback(async (token: string, password: string) => {
    try {
      await bargonjApiClient.post('/auth/invite/accept', { token: token.trim(), password }, { retries: 0 });
      return { ok: true, message: 'حساب سازمانی شما فعال شد. اکنون می‌توانید وارد شوید.' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof ApiClientError ? err.message : 'فعال‌سازی دعوت‌نامه انجام نشد.',
      };
    }
  }, []);

  const getRegistrationPolicy = useCallback(async () => {
    try {
      const res = await bargonjApiClient.get<{ allowDirectRegistration: boolean }>(
        '/auth/registration-policy',
        { retries: 0 }
      );
      return { allowDirectRegistration: Boolean(res.data?.allowDirectRegistration) };
    } catch {
      return { allowDirectRegistration: false };
    }
  }, []);

  const submitRegistrationRequest = useCallback(async (payload: RegisterRequestPayload) => {
    try {
      await bargonjApiClient.post('/auth/register-request', payload, { retries: 0 });
      return {
        ok: true,
        message:
          'درخواست عضویت شما ثبت شد و در صف بررسی مدیر سازمان قرار گرفت. پس از تأیید، دعوت‌نامه فعال‌سازی صادر می‌شود.',
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof ApiClientError ? err.message : 'ثبت درخواست عضویت انجام نشد.',
      };
    }
  }, []);

  const completeOnboarding = useCallback(async () => {
    try {
      const res = await bargonjApiClient.post<{
        completed: boolean;
        onboardingCompletedAt: string;
      }>('/auth/onboarding/complete', {}, { retries: 0 });
      setUser((prev) =>
        prev
          ? { ...prev, onboardingCompletedAt: res.data?.onboardingCompletedAt ?? new Date().toISOString() }
          : prev
      );
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof ApiClientError ? err.message : 'ذخیره وضعیت آشنایی اولیه ناموفق بود.',
      };
    }
  }, []);

  const listSessions = useCallback(async (): Promise<ActiveSessionItem[]> => {
    const res = await bargonjApiClient.get<ActiveSessionItem[]>('/auth/sessions', { retries: 0 });
    return Array.isArray(res.data) ? res.data : [];
  }, []);

  const revokeSession = useCallback(async (sessionId: string) => {
    try {
      await bargonjApiClient.delete(`/auth/sessions/${encodeURIComponent(sessionId)}`, { retries: 0 });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof ApiClientError ? err.message : 'لغو نشست ناموفق بود.',
      };
    }
  }, []);

  const logoutAll = useCallback(async () => {
    if (isApiAuthMode) {
      try {
        await bargonjApiClient.post('/auth/logout-all', {}, { retries: 0 });
      } catch {
        // Proceed with local purge even if network call fails.
      }
    }
    clearClientSession('unauthenticated', null);
  }, [clearClientSession, isApiAuthMode]);

  const value = useMemo<EnterpriseAuthContextValue>(
    () => ({
      isApiAuthMode,
      isProduction: FRONTEND_ENV.isProduction,
      isolation,
      status,
      user,
      serverError,
      twoFactorSetupRequired,
      login,
      logout,
      refreshSession,
      requestPasswordReset,
      resetPassword,
      changePassword,
      acceptInvite,
      getRegistrationPolicy,
      submitRegistrationRequest,
      completeOnboarding,
      listSessions,
      revokeSession,
      logoutAll,
      isAuthModalOpen,
      openAuthModal,
      closeAuthModal,
      registerCachePurgeHandler,
    }),
    [
      acceptInvite,
      changePassword,
      closeAuthModal,
      completeOnboarding,
      getRegistrationPolicy,
      isApiAuthMode,
      isAuthModalOpen,
      isolation,
      listSessions,
      login,
      logout,
      logoutAll,
      openAuthModal,
      refreshSession,
      registerCachePurgeHandler,
      requestPasswordReset,
      resetPassword,
      revokeSession,
      serverError,
      status,
      submitRegistrationRequest,
      twoFactorSetupRequired,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): EnterpriseAuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
