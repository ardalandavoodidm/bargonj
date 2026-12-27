/**
 * Environment-aware Repository Factory.
 * - Production enforces real ApiBargonjRepository (throws loudly if misconfigured).
 * - Development / Staging preview can run isolated demo_local mode when PostgreSQL API is unavailable.
 */

import { FRONTEND_ENV, type FrontendEnvironmentConfig } from '../../config/environment';
import { ApiBargonjRepository } from './apiRepository';
import type { BargonjEnterpriseRepository } from './types';

export function createEnterpriseRepository(
  envConfig: FrontendEnvironmentConfig = FRONTEND_ENV
): BargonjEnterpriseRepository {
  if (envConfig.isProduction && envConfig.dataSource === 'demo_local') {
    throw new Error(
      'Demo local storage mode is forbidden in production. Configure VITE_DATA_SOURCE=api and VITE_API_BASE_URL.'
    );
  }
  return new ApiBargonjRepository();
}

export const enterpriseRepository: BargonjEnterpriseRepository =
  createEnterpriseRepository(FRONTEND_ENV);
