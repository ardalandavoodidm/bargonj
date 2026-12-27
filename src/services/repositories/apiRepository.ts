/**
 * Real NestJS /api/v1 Repository Implementation.
 * Used when VITE_DATA_SOURCE=api (default in Production).
 * Zero mock fallbacks: errors propagate explicitly with requestId correlation.
 */

import {
  API_V1_ROUTES,
  type AuthSessionUser,
  type HealthStatusPayload,
  type MigrationReportPayload,
  type PaginationQuery,
} from '../../contracts/api';
import {
  validateArrayOf,
  validateProductSummary,
  validateQuestionRecord,
} from '../../contracts/validators';
import type {
  ActivityLogEntry,
  ContentStatus,
  LearningMaterial,
  Product,
  ProductCategory,
  Question,
} from '../../types/domain';
import type { FeedbackReport, UatScenario } from '../../types/qa';
import { bargonjApiClient, type BargonjApiClient } from '../api/apiClient';
import {
  mapClientContentStatusToServer,
  mapServerCategory,
  mapServerLearningMaterial,
  mapServerProduct,
  mapServerQuestion,
  sanitizeEnumFilter,
  sanitizeUuidFilter,
} from './apiMappers';
import type { BargonjEnterpriseRepository, PagedResult } from './types';

function toQueryRecord(
  query?: object
): Record<string, string | number | boolean | undefined> | undefined {
  if (!query) return undefined;
  const raw = { ...(query as Record<string, string | number | boolean | undefined>) };
  if (raw.pageSize === undefined && raw.limit !== undefined) {
    raw.pageSize = raw.limit;
    delete raw.limit;
  }
  if (typeof raw.productId === 'string') {
    raw.productId = sanitizeUuidFilter(raw.productId);
  }
  if (typeof raw.categoryId === 'string') {
    raw.categoryId = sanitizeUuidFilter(raw.categoryId);
  }
  if (typeof raw.category === 'string') {
    raw.categorySlug = sanitizeEnumFilter(raw.category);
    delete raw.category;
  }
  if (typeof raw.status === 'string') {
    raw.status = mapClientContentStatusToServer(raw.status as ContentStatus);
  }
  return raw;
}

export class ApiBargonjRepository implements BargonjEnterpriseRepository {
  readonly mode = 'api' as const;

  constructor(private readonly client: BargonjApiClient = bargonjApiClient) {}

  async checkHealth(): Promise<HealthStatusPayload> {
    const res = await this.client.get<HealthStatusPayload>(API_V1_ROUTES.health.base, {
      retries: 0,
    });
    return res.data;
  }

  async getCurrentUser(): Promise<AuthSessionUser | null> {
    const res = await this.client.get<AuthSessionUser | null>(API_V1_ROUTES.auth.me, {
      retries: 0,
    });
    return res.data;
  }

  async listCategories(): Promise<ProductCategory[]> {
    const res = await this.client.get<unknown[]>(API_V1_ROUTES.catalog.categories);
    return Array.isArray(res.data) ? res.data.map(mapServerCategory) : [];
  }

  async listProducts(
    query?: PaginationQuery & { category?: string; status?: ContentStatus }
  ): Promise<PagedResult<Product>> {
    const res = await this.client.get<unknown[]>(API_V1_ROUTES.catalog.products, {
      query: toQueryRecord(query),
    });
    const mapped = Array.isArray(res.data) ? res.data.map(mapServerProduct) : [];
    const validated = validateArrayOf(validateProductSummary)(mapped);
    return {
      items: validated.ok ? validated.value : mapped,
      pagination: res.meta.pagination,
    };
  }

  async getProductById(id: string): Promise<Product> {
    const res = await this.client.get<unknown>(API_V1_ROUTES.catalog.productById(id));
    return mapServerProduct(res.data);
  }

  async updateProductStatus(
    id: string,
    nextStatus: ContentStatus,
    comment?: string
  ): Promise<Product> {
    const res = await this.client.patch<unknown>(API_V1_ROUTES.catalog.productStatus(id), {
      nextStatus: mapClientContentStatusToServer(nextStatus) ?? nextStatus,
      comment,
    });
    return mapServerProduct(res.data);
  }

  async listPlayableQuestions(
    query?: PaginationQuery & { category?: string; productId?: string }
  ): Promise<PagedResult<Question>> {
    const res = await this.client.get<unknown[]>(API_V1_ROUTES.questions.playable, {
      query: toQueryRecord(query),
    });
    const mapped = Array.isArray(res.data) ? res.data.map(mapServerQuestion) : [];
    return { items: mapped, pagination: res.meta.pagination };
  }

  async listQuestions(
    query?: PaginationQuery & { status?: ContentStatus }
  ): Promise<PagedResult<Question>> {
    const res = await this.client.get<unknown[]>(API_V1_ROUTES.questions.list, {
      query: toQueryRecord(query),
    });
    const mapped = Array.isArray(res.data) ? res.data.map(mapServerQuestion) : [];
    const validated = validateArrayOf(validateQuestionRecord)(mapped);
    return {
      items: validated.ok ? validated.value : mapped,
      pagination: res.meta.pagination,
    };
  }

  async listLearningMaterials(
    query?: PaginationQuery & { status?: ContentStatus }
  ): Promise<PagedResult<LearningMaterial>> {
    const res = await this.client.get<unknown[]>(API_V1_ROUTES.learning.materials, {
      query: toQueryRecord(query),
    });
    const mapped = Array.isArray(res.data) ? res.data.map(mapServerLearningMaterial) : [];
    return { items: mapped, pagination: res.meta.pagination };
  }

  async recordProductStudy(productId: string): Promise<void> {
    await this.client.post(API_V1_ROUTES.learning.studyProduct(productId), {});
  }

  async recordProductView(productId: string): Promise<void> {
    await this.client.post(API_V1_ROUTES.learning.viewProduct(productId), {});
  }

  async listFeedbackReports(query?: PaginationQuery): Promise<PagedResult<FeedbackReport>> {
    const res = await this.client.get<FeedbackReport[]>(API_V1_ROUTES.qa.feedback, {
      query: toQueryRecord(query),
    });
    return { items: res.data, pagination: res.meta.pagination };
  }

  async submitFeedbackReport(
    report: Omit<FeedbackReport, 'id' | 'createdAtIso' | 'displayDate'>
  ): Promise<FeedbackReport> {
    const res = await this.client.post<FeedbackReport>(API_V1_ROUTES.qa.feedback, report);
    return res.data;
  }

  async listUatScenarios(): Promise<UatScenario[]> {
    const res = await this.client.get<UatScenario[]>(API_V1_ROUTES.qa.uatScenarios);
    return res.data;
  }

  async listAuditLogs(query?: PaginationQuery): Promise<PagedResult<ActivityLogEntry>> {
    const res = await this.client.get<ActivityLogEntry[]>(API_V1_ROUTES.audit.logs, {
      query: toQueryRecord(query),
    });
    return { items: res.data, pagination: res.meta.pagination };
  }

  async listMigrationReports(): Promise<MigrationReportPayload[]> {
    const res = await this.client.get<MigrationReportPayload[]>(API_V1_ROUTES.migration.reports);
    return res.data;
  }
}
