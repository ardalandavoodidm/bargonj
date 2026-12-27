/**
 * Enterprise Repository Contract separating UI & domain hooks from transport/storage.
 * Implemented by:
 * - ApiBargonjRepository (Production/Staging -> NestJS /api/v1 + PostgreSQL + Redis)
 * - DemoBargonjRepository (Isolated AI Studio/local preview only; never used in Production)
 */

import type {
  AuthSessionUser,
  HealthStatusPayload,
  MigrationReportPayload,
  PaginationMeta,
  PaginationQuery,
} from '../../contracts/api';
import type {
  ActivityLogEntry,
  ContentStatus,
  LearningMaterial,
  Product,
  ProductCategory,
  Question,
} from '../../types/domain';
import type { FeedbackReport, UatScenario } from '../../types/qa';

export interface PagedResult<T> {
  items: T[];
  pagination?: PaginationMeta;
}

export interface BargonjEnterpriseRepository {
  readonly mode: 'api' | 'demo_local';

  // Health & Session
  checkHealth(): Promise<HealthStatusPayload>;
  getCurrentUser(): Promise<AuthSessionUser | null>;

  // Catalog
  listCategories(): Promise<ProductCategory[]>;
  listProducts(query?: PaginationQuery & { category?: string; status?: ContentStatus }): Promise<PagedResult<Product>>;
  getProductById(id: string): Promise<Product>;
  updateProductStatus(id: string, nextStatus: ContentStatus, comment?: string): Promise<Product>;

  // Questions
  listPlayableQuestions(query?: PaginationQuery & { category?: string; productId?: string }): Promise<PagedResult<Question>>;
  listQuestions(query?: PaginationQuery & { status?: ContentStatus }): Promise<PagedResult<Question>>;

  // Learning
  listLearningMaterials(query?: PaginationQuery & { status?: ContentStatus }): Promise<PagedResult<LearningMaterial>>;
  recordProductStudy(productId: string): Promise<void>;

  // QA & Audit
  listFeedbackReports(query?: PaginationQuery): Promise<PagedResult<FeedbackReport>>;
  submitFeedbackReport(report: Omit<FeedbackReport, 'id' | 'createdAtIso' | 'displayDate'>): Promise<FeedbackReport>;
  listUatScenarios(): Promise<UatScenario[]>;
  listAuditLogs(query?: PaginationQuery): Promise<PagedResult<ActivityLogEntry>>;

  // Migration (Admin)
  listMigrationReports(): Promise<MigrationReportPayload[]>;
}
