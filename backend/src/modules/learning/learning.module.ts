import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ContentStatus, Prisma } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  evaluateContentTransition,
  isRecordInTenant,
  resolveReadTenantId,
  resolveSafeSort,
  resolveStatusAfterContentEdit,
  resolveWriteTenantId,
  WorkflowStatus,
} from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  buildQuestionSnapshotFromRecord,
  sanitizeQuestionForClient,
} from '../../common/games/game-engine.utils';
import {
  computeNextSpacedReview,
  determineMasteryLevel,
  evaluateLearningPathEligibility,
  isCertificateEligible,
} from '../../common/phase5/learning-social.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class MaterialQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;
}

class UpsertMaterialDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MaxLength(40)
  materialType!: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  learningObjectives?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(512)
  mediaUrl?: string;

  @IsOptional()
  @IsUUID()
  mediaAssetId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  estimatedMins?: number;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  contentSource?: string;

  @IsOptional()
  @IsBoolean()
  sourceVerified?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  changeNote?: string;
}

class TransitionMaterialDto {
  @IsEnum(ContentStatus)
  nextStatus!: ContentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

class UpsertLearningPathDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsArray()
  nodeIds!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(400)
  contentSource?: string;

  @IsOptional()
  @IsBoolean()
  sourceVerified?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

class CreateLearningPathAssignmentDto {
  @IsUUID()
  pathId!: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  unitId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @IsUUID()
  positionId?: string;

  @IsOptional()
  @IsUUID()
  prerequisitePathId?: string;

  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  passScorePercent?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxAttempts?: number;

  @IsOptional()
  @IsString()
  dueAt?: string;

  @IsOptional()
  @IsBoolean()
  issueCertificate?: boolean;
}

class RecordPathAttemptDto {
  @IsInt()
  @Min(0)
  @Max(100)
  scorePercent!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  progressPercent?: number;
}

class RecordReviewOutcomeDto {
  @IsUUID()
  questionId!: string;

  @IsBoolean()
  isCorrect!: boolean;
}

@Injectable()
export class LearningService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyProgress(userId: string) {
    const [progress, reviewCount, activeDates] = await this.prisma.$transaction([
      this.prisma.userLearningProgress.findUnique({ where: { userId } }),
      this.prisma.questionReviewSchedule.count({
        where: { userId, nextReviewAt: { lte: new Date() } },
      }),
      this.prisma.userStreakDate.findMany({
        where: { userId },
        orderBy: { isoDate: 'desc' },
        take: 60,
        select: { isoDate: true },
      }),
    ]);

    return {
      progress: progress ?? {
        userId,
        totalXp: 0,
        level: 1,
        currentStreak: 0,
        longestStreak: 0,
        coinBalance: 0,
        questionsAnswered: 0,
        correctAnswers: 0,
      },
      dueReviewCount: reviewCount,
      recentActiveDates: activeDates.map((d) => d.isoDate),
    };
  }

  async getWeeklySummary(userId: string, weekOffsetRaw?: string) {
    const weekOffset = weekOffsetRaw === '-1' ? -1 : 0;
    const now = new Date();
    const dayOfWeek = now.getDay();
    const daysSinceSaturday = (dayOfWeek + 1) % 7;

    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - daysSinceSaturday + weekOffset * 7);

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const [sessions, streakDates, progress] = await this.prisma.$transaction([
      this.prisma.gameSession.findMany({
        where: { userId, startedAt: { gte: weekStart, lt: weekEnd } },
        select: {
          totalQuestions: true,
          correctAnswers: true,
          durationSeconds: true,
          xpAwarded: true,
          coinsAwarded: true,
          startedAt: true,
        },
      }),
      this.prisma.userStreakDate.findMany({
        where: {
          userId,
          isoDate: {
            gte: weekStart.toISOString().slice(0, 10),
            lt: weekEnd.toISOString().slice(0, 10),
          },
        },
        select: { isoDate: true },
      }),
      this.prisma.userLearningProgress.findUnique({
        where: { userId },
        select: { currentStreak: true, longestStreak: true },
      }),
    ]);

    const totals = sessions.reduce(
      (acc, session) => {
        acc.sessionsCount += 1;
        acc.questionsAnswered += session.totalQuestions;
        acc.correctAnswers += session.correctAnswers;
        acc.durationSeconds += session.durationSeconds;
        acc.xpEarned += session.xpAwarded;
        acc.coinsEarned += session.coinsAwarded;
        return acc;
      },
      {
        sessionsCount: 0,
        questionsAnswered: 0,
        correctAnswers: 0,
        durationSeconds: 0,
        xpEarned: 0,
        coinsEarned: 0,
      },
    );

    return {
      weekOffset,
      weekStartIso: weekStart.toISOString().slice(0, 10),
      activeDaysCount: streakDates.length,
      sessionsCount: totals.sessionsCount,
      questionsAnswered: totals.questionsAnswered,
      correctAnswers: totals.correctAnswers,
      accuracyPercent:
        totals.questionsAnswered > 0
          ? Math.round((totals.correctAnswers / totals.questionsAnswered) * 100)
          : null,
      minutesSpent: Math.round(totals.durationSeconds / 60),
      xpEarned: totals.xpEarned,
      coinsEarned: totals.coinsEarned,
      currentStreak: progress?.currentStreak ?? 0,
      longestStreak: progress?.longestStreak ?? 0,
    };
  }

  // ---- Learning Materials CRUD + Workflow + Version History ----
  async listMaterials(query: MaterialQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const canViewDrafts = actor.role !== 'employee';

    const where: Prisma.LearningMaterialWhereInput = {
      isArchived: false,
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      ...(query.productId ? { productId: query.productId } : {}),
      ...(canViewDrafts
        ? query.status
          ? { contentStatus: query.status }
          : {}
        : { contentStatus: ContentStatus.Published }),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { summary: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy = resolveSafeSort({
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      allowedFields: ['title', 'estimatedMins', 'contentStatus', 'versionNumber', 'updatedAt'],
      defaultField: 'updatedAt',
    });

    const [items, total] = await this.prisma.$transaction([
      this.prisma.learningMaterial.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy,
        include: { product: { select: { id: true, nameFa: true } } },
      }),
      this.prisma.learningMaterial.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async createMaterial(dto: UpsertMaterialDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    return this.prisma.$transaction(async (tx) => {
      const material = await tx.learningMaterial.create({
        data: {
          companyId: tenant.companyId,
          productId: dto.productId ?? null,
          title: dto.title.trim(),
          materialType: dto.materialType.trim(),
          summary: dto.summary?.trim() ?? null,
          body: dto.body ?? null,
          learningObjectives: (dto.learningObjectives ?? []) as Prisma.InputJsonValue,
          mediaUrl: dto.mediaUrl?.trim() ?? null,
          mediaAssetId: dto.mediaAssetId ?? null,
          estimatedMins: dto.estimatedMins ?? 3,
          contentSource: dto.contentSource?.trim() ?? null,
          sourceVerified: dto.sourceVerified ?? false,
          contentStatus: ContentStatus.Draft,
          versionNumber: 1,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });

      if (dto.mediaAssetId) {
        await tx.mediaReference.create({
          data: {
            assetId: dto.mediaAssetId,
            entityType: 'LearningMaterial',
            entityId: material.id,
            fieldName: 'mediaUrl',
          },
        });
        await tx.mediaAsset.update({
          where: { id: dto.mediaAssetId },
          data: { referenceCount: { increment: 1 }, lastUsedAt: new Date() },
        });
      }

      await tx.contentVersion.create({
        data: {
          companyId: tenant.companyId,
          entityType: 'LearningMaterial',
          entityId: material.id,
          materialId: material.id,
          versionNumber: 1,
          action: 'CREATED',
          statusAfter: ContentStatus.Draft,
          contentSource: material.contentSource,
          sourceVerified: material.sourceVerified,
          changeNote: dto.changeNote ?? 'ایجاد محتوای آموزشی جدید',
          snapshot: material as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: tenant.companyId,
          actorUserId: actor.userId,
          action: 'CREATE_LEARNING_MATERIAL',
          entityType: 'LearningMaterial',
          entityId: material.id,
          summary: `محتوای آموزشی ایجاد شد: ${material.title}`,
        },
      });

      return material;
    });
  }

  async updateMaterial(id: string, dto: UpsertMaterialDto, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.learningMaterial.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('محتوای آموزشی یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('ویرایش محتوای شرکت دیگر مجاز نیست.');
      }

      const nextStatus = resolveStatusAfterContentEdit(
        existing.contentStatus as WorkflowStatus,
      ) as ContentStatus;
      const nextVersion = existing.versionNumber + 1;

      const updatedCount = await tx.learningMaterial.updateMany({
        where: { id, versionNumber: dto.expectedVersion ?? existing.versionNumber },
        data: {
          productId: dto.productId !== undefined ? dto.productId : existing.productId,
          title: dto.title.trim(),
          materialType: dto.materialType.trim(),
          summary: dto.summary !== undefined ? dto.summary.trim() : existing.summary,
          body: dto.body !== undefined ? dto.body : existing.body,
          ...(dto.learningObjectives !== undefined
            ? { learningObjectives: dto.learningObjectives as Prisma.InputJsonValue }
            : {}),
          mediaUrl: dto.mediaUrl !== undefined ? dto.mediaUrl.trim() : existing.mediaUrl,
          estimatedMins: dto.estimatedMins ?? existing.estimatedMins,
          contentSource: dto.contentSource !== undefined ? dto.contentSource.trim() : existing.contentSource,
          sourceVerified: dto.sourceVerified ?? existing.sourceVerified,
          contentStatus: nextStatus,
          needsResubmission: existing.contentStatus === ContentStatus.Published || existing.contentStatus === ContentStatus.Approved,
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });
      if (updatedCount.count === 0) {
        throw new ConflictException('تعارض هم‌زمانی: این درسنامه هم‌زمان ویرایش شده است.');
      }

      const fresh = await tx.learningMaterial.findUniqueOrThrow({ where: { id } });
      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'LearningMaterial',
          entityId: id,
          materialId: id,
          versionNumber: nextVersion,
          action: 'UPDATED',
          statusBefore: existing.contentStatus,
          statusAfter: fresh.contentStatus,
          contentSource: fresh.contentSource,
          sourceVerified: fresh.sourceVerified,
          changeNote: dto.changeNote ?? 'ویرایش درسنامه',
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'UPDATE_LEARNING_MATERIAL',
          entityType: 'LearningMaterial',
          entityId: id,
          summary: `درسنامه «${fresh.title}» به نسخه ${nextVersion} به‌روزرسانی شد`,
        },
      });

      return fresh;
    });
  }

  async transitionMaterial(id: string, dto: TransitionMaterialDto, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.learningMaterial.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('محتوای آموزشی یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('تغییر وضعیت محتوای شرکت دیگر مجاز نیست.');
      }

      const evaluation = evaluateContentTransition({
        currentStatus: existing.contentStatus as WorkflowStatus,
        nextStatus: dto.nextStatus as WorkflowStatus,
        actorRole: actor.role,
        requireSourceVerification: false,
        sourceVerified: existing.sourceVerified,
        contentSource: existing.contentSource,
        comment: dto.comment,
      });
      if (!evaluation.ok) {
        if (evaluation.code === 'FORBIDDEN') throw new ForbiddenException(evaluation.message);
        throw new BadRequestException(evaluation.message);
      }

      const nextVersion = existing.versionNumber + 1;
      const now = new Date();
      const updatedCount = await tx.learningMaterial.updateMany({
        where: { id, versionNumber: dto.expectedVersion ?? existing.versionNumber },
        data: {
          contentStatus: dto.nextStatus,
          reviewComment: dto.comment?.trim() ?? existing.reviewComment,
          needsResubmission: dto.nextStatus === ContentStatus.NeedsRevision,
          isArchived: dto.nextStatus === ContentStatus.Archived,
          ...(dto.nextStatus === ContentStatus.Approved ? { approvedAt: now, approvedByUserId: actor.userId } : {}),
          ...(dto.nextStatus === ContentStatus.Published ? { publishedAt: now } : {}),
          ...(dto.nextStatus === ContentStatus.Archived ? { archivedAt: now } : {}),
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });
      if (updatedCount.count === 0) {
        throw new ConflictException('تعارض هم‌زمانی در تغییر وضعیت درسنامه.');
      }

      const fresh = await tx.learningMaterial.findUniqueOrThrow({ where: { id } });
      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'LearningMaterial',
          entityId: id,
          materialId: id,
          versionNumber: nextVersion,
          action: `STATUS_${dto.nextStatus.toUpperCase()}`,
          statusBefore: existing.contentStatus,
          statusAfter: fresh.contentStatus,
          changeNote: dto.comment?.trim() ?? null,
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: `LEARNING_${dto.nextStatus.toUpperCase()}`,
          entityType: 'LearningMaterial',
          entityId: id,
          summary: `وضعیت درسنامه «${fresh.title}» به ${dto.nextStatus} تغییر یافت`,
        },
      });

      return fresh;
    });
  }

  async restoreMaterialVersion(id: string, versionNumber: number, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.learningMaterial.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('درسنامه یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('بازیابی نسخه شرکت دیگر مجاز نیست.');
      }
      const target = await tx.contentVersion.findUnique({
        where: { entityType_entityId_versionNumber: { entityType: 'LearningMaterial', entityId: id, versionNumber } },
      });
      if (!target) throw new NotFoundException('نسخه یافت نشد.');
      const snap = target.snapshot as Record<string, unknown>;
      const nextVersion = existing.versionNumber + 1;

      const fresh = await tx.learningMaterial.update({
        where: { id },
        data: {
          title: typeof snap.title === 'string' ? snap.title : existing.title,
          summary: typeof snap.summary === 'string' ? snap.summary : existing.summary,
          body: typeof snap.body === 'string' ? snap.body : existing.body,
          contentStatus: ContentStatus.Draft,
          isArchived: false,
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });
      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'LearningMaterial',
          entityId: id,
          materialId: id,
          versionNumber: nextVersion,
          action: 'RESTORED',
          statusBefore: existing.contentStatus,
          statusAfter: ContentStatus.Draft,
          restoredFromVersion: versionNumber,
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'RESTORE_LEARNING_VERSION',
          entityType: 'LearningMaterial',
          entityId: id,
          summary: `درسنامه از نسخه ${versionNumber} بازیابی شد`,
        },
      });
      return fresh;
    });
  }

  // ---- Learning Paths CRUD ----
  async listPaths(query: PaginationQueryDto & { companyId?: string }, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.learningPath.findMany({
      where: {
        ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
        ...(actor.role === 'employee' ? { status: ContentStatus.Published } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createPath(dto: UpsertLearningPathDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.$transaction(async (tx) => {
      const lp = await tx.learningPath.create({
        data: {
          companyId: tenant.companyId,
          title: dto.title.trim(),
          description: dto.description?.trim() ?? null,
          department: dto.department?.trim() ?? null,
          nodeIds: dto.nodeIds as Prisma.InputJsonValue,
          contentSource: dto.contentSource?.trim() ?? null,
          sourceVerified: dto.sourceVerified ?? false,
          status: ContentStatus.Draft,
          versionNumber: 1,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId: tenant.companyId,
          actorUserId: actor.userId,
          action: 'CREATE_LEARNING_PATH',
          entityType: 'LearningPath',
          entityId: lp.id,
          summary: `مسیر آموزشی ایجاد شد: ${lp.title}`,
        },
      });
      return lp;
    });
  }

  // ---- Phase 5: Real Knowledge Profile (Strictly Separates View vs Study vs Mastery) ----
  async getKnowledgeProfile(userId: string) {
    const [records, dueReviewsCount, recentSessions, enrollments] = await this.prisma.$transaction([
      this.prisma.userProductKnowledge.findMany({
        where: { userId },
        orderBy: { lastActivityAt: 'desc' },
      }),
      this.prisma.questionReviewSchedule.count({
        where: { userId, nextReviewAt: { lte: new Date() } },
      }),
      this.prisma.gameSession.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
        take: 15,
        select: {
          id: true,
          mode: true,
          status: true,
          totalQuestions: true,
          correctAnswers: true,
          accuracyPercent: true,
          xpAwarded: true,
          coinsAwarded: true,
          startedAt: true,
          completedAt: true,
        },
      }),
      this.prisma.userLearningPathEnrollment.findMany({
        where: { userId },
        include: { path: { select: { id: true, title: true } } },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    const productIds = records.map((r) => r.productId);
    const products = productIds.length
      ? await this.prisma.product.findMany({
          where: { id: { in: productIds } },
          select: { id: true, nameFa: true, brand: true, categoryId: true },
        })
      : [];
    const productMap = new Map(products.map((p) => [p.id, p]));

    const enriched = records.map((r) => ({
      ...r,
      product: productMap.get(r.productId) ?? null,
    }));

    const masteredProducts = enriched.filter((r) => r.masteryLevel === 'mastered');
    const weakProducts = enriched.filter(
      (r) => r.questionsAnswered >= 2 && r.accuracyPercent < 70,
    );
    const viewedOnlyProducts = enriched.filter((r) => r.masteryLevel === 'viewed');
    const studiedOnlyProducts = enriched.filter((r) => r.masteryLevel === 'studied');

    return {
      summary: {
        totalTrackedProducts: enriched.length,
        masteredCount: masteredProducts.length,
        studiedOnlyCount: studiedOnlyProducts.length,
        viewedOnlyCount: viewedOnlyProducts.length,
        weakCount: weakProducts.length,
        dueReviewsCount,
      },
      weakProducts,
      masteredProducts,
      products: enriched,
      recentSessions,
      enrollments,
    };
  }

  /**
   * Records a product page view ONLY. Never marks studied or mastered.
   */
  async recordProductView(userId: string, productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('محصول یافت نشد.');

    const existing = await this.prisma.userProductKnowledge.findUnique({
      where: { userId_productId: { userId, productId } },
    });
    const nextViewCount = (existing?.viewCount ?? 0) + 1;
    const mastery = determineMasteryLevel({
      studied: existing?.studied ?? false,
      viewCount: nextViewCount,
      questionsAnswered: existing?.questionsAnswered ?? 0,
      correctAnswers: existing?.correctAnswers ?? 0,
      attempts: existing?.attempts ?? 0,
    });

    return this.prisma.userProductKnowledge.upsert({
      where: { userId_productId: { userId, productId } },
      update: {
        viewCount: nextViewCount,
        masteryLevel: mastery.level,
        lastActivityAt: new Date(),
      },
      create: {
        userId,
        productId,
        studied: false,
        viewCount: 1,
        masteryLevel: mastery.level,
        lastActivityAt: new Date(),
      },
    });
  }

  /**
   * Marks a product as studied. Mastery still requires >=4 questions, >=85% accuracy, and >=2 attempts.
   */
  async recordProductStudy(userId: string, productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('محصول یافت نشد.');

    const existing = await this.prisma.userProductKnowledge.findUnique({
      where: { userId_productId: { userId, productId } },
    });
    const mastery = determineMasteryLevel({
      studied: true,
      viewCount: existing?.viewCount ?? 1,
      questionsAnswered: existing?.questionsAnswered ?? 0,
      correctAnswers: existing?.correctAnswers ?? 0,
      attempts: existing?.attempts ?? 0,
    });

    return this.prisma.userProductKnowledge.upsert({
      where: { userId_productId: { userId, productId } },
      update: {
        studied: true,
        studiedAt: existing?.studiedAt ?? new Date(),
        masteryLevel: mastery.level,
        lastActivityAt: new Date(),
      },
      create: {
        userId,
        productId,
        studied: true,
        studiedAt: new Date(),
        viewCount: 1,
        masteryLevel: mastery.level,
        lastActivityAt: new Date(),
      },
    });
  }

  /**
   * Returns sanitized due spaced-repetition questions (NO answers/explanations leaked).
   */
  async getReviewQueue(userId: string, limitRaw?: string) {
    const limit = Math.min(30, Math.max(1, Number.parseInt(limitRaw ?? '10', 10) || 10));
    const dueItems = await this.prisma.questionReviewSchedule.findMany({
      where: { userId, nextReviewAt: { lte: new Date() } },
      orderBy: { nextReviewAt: 'asc' },
      take: limit,
      include: {
        question: {
          select: {
            id: true,
            versionNumber: true,
            productId: true,
            questionType: true,
            difficulty: true,
            prompt: true,
            explanation: true,
            contentSource: true,
            sourceVerified: true,
            contentStatus: true,
            payload: true,
          },
        },
      },
    });

    return {
      dueCount: dueItems.length,
      items: dueItems.map((item) => {
        const snapshot = buildQuestionSnapshotFromRecord({
          ...item.question,
          questionType: String(item.question.questionType),
        });
        return {
          scheduleId: item.id,
          repetitions: item.repetitions,
          intervalDays: item.intervalDays,
          nextReviewAt: item.nextReviewAt,
          question: sanitizeQuestionForClient(snapshot),
        };
      }),
    };
  }

  async recordSpacedReviewOutcome(userId: string, dto: RecordReviewOutcomeDto) {
    const question = await this.prisma.question.findUnique({
      where: { id: dto.questionId },
      select: { id: true, productId: true },
    });
    if (!question) throw new NotFoundException('سؤال یافت نشد.');

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.questionReviewSchedule.findUnique({
        where: { userId_questionId: { userId, questionId: dto.questionId } },
      });
      const currentStage = existing?.repetitions ?? 0;
      const next = computeNextSpacedReview({
        currentStage,
        isCorrect: dto.isCorrect,
        todayIso: new Date().toISOString().slice(0, 10),
      });
      const nextReviewAt = new Date(`${next.nextDueDate}T00:00:00.000Z`);

      const schedule = await tx.questionReviewSchedule.upsert({
        where: { userId_questionId: { userId, questionId: dto.questionId } },
        update: {
          repetitions: next.nextStage,
          intervalDays: next.intervalDays,
          masteryScore: dto.isCorrect ? Math.min(100, (existing?.masteryScore ?? 0) + 20) : 0,
          lastAnsweredAt: new Date(),
          nextReviewAt,
        },
        create: {
          userId,
          questionId: dto.questionId,
          repetitions: next.nextStage,
          intervalDays: next.intervalDays,
          masteryScore: dto.isCorrect ? 20 : 0,
          lastAnsweredAt: new Date(),
          nextReviewAt,
        },
      });

      const prevKnow = await tx.userProductKnowledge.findUnique({
        where: { userId_productId: { userId, productId: question.productId } },
      });
      const answered = (prevKnow?.questionsAnswered ?? 0) + 1;
      const correct = (prevKnow?.correctAnswers ?? 0) + (dto.isCorrect ? 1 : 0);
      const attempts = (prevKnow?.attempts ?? 0) + 1;
      const mastery = determineMasteryLevel({
        studied: prevKnow?.studied ?? false,
        viewCount: prevKnow?.viewCount ?? 0,
        questionsAnswered: answered,
        correctAnswers: correct,
        attempts,
      });

      const knowledge = await tx.userProductKnowledge.upsert({
        where: { userId_productId: { userId, productId: question.productId } },
        update: {
          questionsAnswered: answered,
          correctAnswers: correct,
          attempts,
          accuracyPercent: Math.round(mastery.accuracyPercent),
          masteryLevel: mastery.level,
          lastActivityAt: new Date(),
        },
        create: {
          userId,
          productId: question.productId,
          studied: false,
          questionsAnswered: 1,
          correctAnswers: dto.isCorrect ? 1 : 0,
          attempts: 1,
          accuracyPercent: Math.round(mastery.accuracyPercent),
          masteryLevel: mastery.level,
          lastActivityAt: new Date(),
        },
      });

      return { schedule, knowledge, next };
    });
  }

  // ---- Phase 5: Learning Path Assignments & Certificates ----
  async createPathAssignment(dto: CreateLearningPathAssignmentDto, actor: AuthenticatedPrincipal) {
    const path = await this.prisma.learningPath.findUnique({ where: { id: dto.pathId } });
    if (!path) throw new NotFoundException('مسیر آموزشی یافت نشد.');
    const tenant = resolveWriteTenantId(actor, dto.companyId ?? path.companyId ?? undefined);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    if (dto.prerequisitePathId && dto.prerequisitePathId === dto.pathId) {
      throw new BadRequestException('یک مسیر نمی‌تواند پیش‌نیاز خودش باشد.');
    }

    const dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
    if (dueAt && Number.isNaN(dueAt.getTime())) {
      throw new BadRequestException('تاریخ مهلت معتبر نیست.');
    }

    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.learningPathAssignment.create({
        data: {
          pathId: dto.pathId,
          companyId: tenant.companyId,
          branchId: dto.branchId ?? null,
          unitId: dto.unitId ?? null,
          department: dto.department?.trim() ?? null,
          positionId: dto.positionId ?? null,
          prerequisitePathId: dto.prerequisitePathId ?? null,
          isMandatory: dto.isMandatory ?? false,
          passScorePercent: dto.passScorePercent ?? 80,
          maxAttempts: dto.maxAttempts ?? 3,
          dueAt,
          issueCertificate: dto.issueCertificate ?? false,
          createdByUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: tenant.companyId,
          actorUserId: actor.userId,
          action: 'CREATE_PATH_ASSIGNMENT',
          entityType: 'LearningPathAssignment',
          entityId: assignment.id,
          summary: `تخصیص مسیر «${path.title}» ثبت شد`,
        },
      });

      return assignment;
    });
  }

  async getMyAssignedPaths(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        companyId: true,
        branchId: true,
        unitId: true,
        department: true,
        positionId: true,
      },
    });
    if (!user) throw new NotFoundException('کاربر یافت نشد.');

    const [assignments, enrollments] = await this.prisma.$transaction([
      this.prisma.learningPathAssignment.findMany({
        where: {
          ...(user.companyId
            ? { OR: [{ companyId: user.companyId }, { companyId: null }] }
            : {}),
        },
        include: {
          path: {
            select: { id: true, title: true, description: true, department: true, status: true },
          },
        },
        orderBy: [{ isMandatory: 'desc' }, { dueAt: 'asc' }],
      }),
      this.prisma.userLearningPathEnrollment.findMany({ where: { userId } }),
    ]);

    const enrollmentMap = new Map(enrollments.map((e) => [e.pathId, e]));
    const completedPathIds = enrollments
      .filter((e) => e.status === 'completed')
      .map((e) => e.pathId);

    return assignments
      .map((assignment) => {
        const enrollment = enrollmentMap.get(assignment.pathId) ?? null;
        const eligibility = evaluateLearningPathEligibility({
          userOrg: {
            companyId: user.companyId,
            branchId: user.branchId,
            unitId: user.unitId,
            departmentId: user.department,
            positionId: user.positionId,
          },
          assignment: {
            companyId: assignment.companyId,
            branchId: assignment.branchId,
            unitId: assignment.unitId,
            departmentId: assignment.department,
            positionId: assignment.positionId,
            prerequisitePathId: assignment.prerequisitePathId,
            dueDate: assignment.dueAt,
            maxAttempts: assignment.maxAttempts,
            passingScorePercent: assignment.passScorePercent,
            issueCertificate: assignment.issueCertificate,
          },
          completedPathIds,
          attemptsUsed: enrollment?.attemptsUsed ?? 0,
        });
        return { assignment, enrollment, eligibility };
      })
      .filter((item) => item.eligibility.matchesOrg);
  }

  async recordPathAttempt(pathId: string, dto: RecordPathAttemptDto, actor: AuthenticatedPrincipal) {
    const [user, assignments, existing, completedEnrollments] = await this.prisma.$transaction([
      this.prisma.user.findUnique({
        where: { id: actor.userId },
        select: { companyId: true, branchId: true, unitId: true, department: true, positionId: true },
      }),
      this.prisma.learningPathAssignment.findMany({ where: { pathId } }),
      this.prisma.userLearningPathEnrollment.findUnique({
        where: { userId_pathId: { userId: actor.userId, pathId } },
      }),
      this.prisma.userLearningPathEnrollment.findMany({
        where: { userId: actor.userId, status: 'completed' },
        select: { pathId: true },
      }),
    ]);
    if (!user) throw new NotFoundException('کاربر یافت نشد.');

    const matchedAssignment = assignments.find(
      (a) =>
        (!a.companyId || a.companyId === user.companyId) &&
        (!a.branchId || a.branchId === user.branchId) &&
        (!a.unitId || a.unitId === user.unitId) &&
        (!a.department || a.department === user.department) &&
        (!a.positionId || a.positionId === user.positionId),
    );
    const passThreshold = matchedAssignment?.passScorePercent ?? 80;
    const maxAttempts = matchedAssignment?.maxAttempts ?? 3;
    const issueCertificate = matchedAssignment?.issueCertificate ?? false;

    const attemptsUsed = existing?.attemptsUsed ?? 0;
    const eligibility = evaluateLearningPathEligibility({
      userOrg: {
        companyId: user.companyId,
        branchId: user.branchId,
        unitId: user.unitId,
        departmentId: user.department,
        positionId: user.positionId,
      },
      assignment: matchedAssignment
        ? {
            companyId: matchedAssignment.companyId,
            branchId: matchedAssignment.branchId,
            unitId: matchedAssignment.unitId,
            departmentId: matchedAssignment.department,
            positionId: matchedAssignment.positionId,
            prerequisitePathId: matchedAssignment.prerequisitePathId,
            dueDate: matchedAssignment.dueAt,
            maxAttempts,
            passingScorePercent: passThreshold,
            issueCertificate,
          }
        : { maxAttempts, passingScorePercent: passThreshold, issueCertificate },
      completedPathIds: completedEnrollments.map((c) => c.pathId),
      attemptsUsed,
    });
    if (!eligibility.canAttempt) {
      throw new ConflictException(eligibility.reasons[0] ?? 'امکان ثبت تلاش جدید وجود ندارد.');
    }

    const passed = dto.scorePercent >= passThreshold;
    const nextAttempts = attemptsUsed + 1;
    const bestScore = Math.max(existing?.bestScorePercent ?? 0, dto.scorePercent);
    const certificateEligible = isCertificateEligible({
      scorePercent: dto.scorePercent,
      passingScorePercent: passThreshold,
      issueCertificate,
    });
    const certificateCode =
      existing?.certificateCode ??
      (certificateEligible
        ? `CERT-${pathId.slice(0, 8).toUpperCase()}-${actor.userId.slice(0, 6).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`
        : null);

    return this.prisma.userLearningPathEnrollment.upsert({
      where: { userId_pathId: { userId: actor.userId, pathId } },
      update: {
        status: passed || existing?.status === 'completed' ? 'completed' : 'in_progress',
        progressPercent: passed ? 100 : Math.max(existing?.progressPercent ?? 0, dto.progressPercent ?? 0),
        bestScorePercent: bestScore,
        attemptsUsed: nextAttempts,
        ...(certificateCode ? { certificateCode } : {}),
        ...(passed && !existing?.completedAt ? { completedAt: new Date() } : {}),
      },
      create: {
        userId: actor.userId,
        pathId,
        status: passed ? 'completed' : 'in_progress',
        progressPercent: passed ? 100 : (dto.progressPercent ?? 0),
        bestScorePercent: bestScore,
        attemptsUsed: 1,
        certificateCode,
        completedAt: passed ? new Date() : null,
      },
    });
  }
}

@ApiTags('Learning')
@ApiBearerAuth()
@Controller('learning')
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  @Get('progress')
  getMyProgress(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.learningService.getMyProgress(user.userId);
  }

  @Get('weekly-summary')
  @ApiQuery({ name: 'weekOffset', required: false, enum: ['0', '-1'] })
  getWeeklySummary(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query('weekOffset') weekOffset?: string,
  ) {
    return this.learningService.getWeeklySummary(user.userId, weekOffset);
  }

  @Get('materials')
  listMaterials(@Query() query: MaterialQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.learningService.listMaterials(query, actor);
  }

  @Post('materials')
  @Roles('super_admin', 'org_admin', 'content_manager', 'training_manager', 'approver')
  createMaterial(@Body() dto: UpsertMaterialDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.learningService.createMaterial(dto, actor);
  }

  @Put('materials/:id')
  @Roles('super_admin', 'org_admin', 'content_manager', 'training_manager', 'approver')
  updateMaterial(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertMaterialDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.learningService.updateMaterial(id, dto, actor);
  }

  @Patch('materials/:id/status')
  @Roles('super_admin', 'org_admin', 'content_manager', 'training_manager', 'approver')
  transitionMaterial(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionMaterialDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.learningService.transitionMaterial(id, dto, actor);
  }

  @Post('materials/:id/versions/:versionNumber/restore')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  restoreMaterialVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.learningService.restoreMaterialVersion(id, versionNumber, actor);
  }

  @Get('paths')
  listPaths(
    @Query() query: PaginationQueryDto & { companyId?: string },
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.learningService.listPaths(query, actor);
  }

  @Post('paths')
  @Roles('super_admin', 'org_admin', 'training_manager', 'approver')
  createPath(@Body() dto: UpsertLearningPathDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.learningService.createPath(dto, actor);
  }

  @Get('knowledge-profile')
  @ApiOperation({ summary: 'Get authenticated employee real knowledge profile and weak topics' })
  getKnowledgeProfile(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.learningService.getKnowledgeProfile(user.userId);
  }

  @Post('products/:productId/view')
  @ApiOperation({ summary: 'Record product view only (never awards mastery)' })
  recordProductView(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedPrincipal,
  ) {
    return this.learningService.recordProductView(user.userId, productId);
  }

  @Post('products/:productId/study')
  @ApiOperation({ summary: 'Record product studied state (still requires quiz mastery)' })
  recordProductStudy(
    @Param('productId', ParseUUIDPipe) productId: string,
    @CurrentUser() user: AuthenticatedPrincipal,
  ) {
    return this.learningService.recordProductStudy(user.userId, productId);
  }

  @Get('review-queue')
  @ApiOperation({ summary: 'Get sanitized due spaced-repetition review questions' })
  @ApiQuery({ name: 'limit', required: false })
  getReviewQueue(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query('limit') limit?: string,
  ) {
    return this.learningService.getReviewQueue(user.userId, limit);
  }

  @Post('review-queue/outcome')
  @ApiOperation({ summary: 'Update spaced-repetition schedule and product mastery after review' })
  recordReviewOutcome(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() dto: RecordReviewOutcomeDto,
  ) {
    return this.learningService.recordSpacedReviewOutcome(user.userId, dto);
  }

  @Get('paths/assigned')
  @ApiOperation({ summary: 'List learning paths assigned to authenticated user organizational scope' })
  getMyAssignedPaths(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.learningService.getMyAssignedPaths(user.userId);
  }

  @Post('paths/assignments')
  @Roles('super_admin', 'org_admin', 'training_manager')
  @ApiOperation({ summary: 'Assign a learning path by company, branch, unit, department, or position' })
  createPathAssignment(
    @Body() dto: CreateLearningPathAssignmentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.learningService.createPathAssignment(dto, actor);
  }

  @Post('paths/:pathId/attempt')
  @ApiOperation({ summary: 'Record a learning path attempt and issue certificate if eligible' })
  recordPathAttempt(
    @Param('pathId', ParseUUIDPipe) pathId: string,
    @Body() dto: RecordPathAttemptDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.learningService.recordPathAttempt(pathId, dto, actor);
  }
}

@Module({
  controllers: [LearningController],
  providers: [LearningService],
  exports: [LearningService],
})
export class LearningModule {}
