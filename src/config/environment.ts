/**
 * Shared Environment Separation Config (Development / Staging / Production).
 * Strict boundary: production mode never silently falls back to local demo data.
 */

export type AppEnvironment = 'development' | 'staging' | 'production';
export type DataSourceMode = 'demo_local' | 'api' | 'firebase_legacy';

export interface FrontendEnvironmentConfig {
  env: AppEnvironment;
  dataSource: DataSourceMode;
  apiBaseUrl: string;
  apiTimeoutMs: number;
  allowDemoFallback: boolean;
  isProduction: boolean;
  realRewardsEnabled: boolean;
}

function normalizeEnv(raw: unknown): AppEnvironment {
  if (raw === 'production' || raw === 'staging' || raw === 'development') {
    return raw;
  }
  return 'development';
}

function normalizeDataSource(raw: unknown, env: AppEnvironment): DataSourceMode {
  if (raw === 'api' || raw === 'demo_local' || raw === 'firebase_legacy') {
    // In production, never silently default to demo_local unless explicitly forced via flag
    return raw;
  }
  return env === 'production' ? 'api' : 'demo_local';
}

function normalizeBaseUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '/api/v1';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '/api/v1';
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

export function resolveFrontendEnvironment(
  envVars?: Record<string, string | undefined>
): FrontendEnvironmentConfig {
  const source: Record<string, string | undefined> =
    envVars ??
    (typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as unknown as Record<string, string | undefined>)
      : {});

  const modeHint = source.VITE_APP_ENV ?? source.MODE;
  const env = normalizeEnv(modeHint);
  const apiBaseUrl = normalizeBaseUrl(source.VITE_API_BASE_URL);
  const rawTimeout = Number.parseInt(source.VITE_API_TIMEOUT_MS ?? '15000', 10);
  const apiTimeoutMs = Number.isFinite(rawTimeout) && rawTimeout >= 1000 ? rawTimeout : 15000;
  const dataSource = normalizeDataSource(source.VITE_DATA_SOURCE, env);

  return {
    env,
    dataSource,
    apiBaseUrl,
    apiTimeoutMs,
    // Strict production guarantee: never silently substitute demo data on API failure in production
    allowDemoFallback: env !== 'production' && source.VITE_ALLOW_DEMO_FALLBACK !== 'false',
    isProduction: env === 'production',
    // Real-world rewards remain locked until explicit backend + security sign-off.
    realRewardsEnabled: source.VITE_REAL_REWARDS_ENABLED === 'true',
  };
}

export const FRONTEND_ENV: FrontendEnvironmentConfig = resolveFrontendEnvironment();
