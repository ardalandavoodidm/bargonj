import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ContentStatus, Prisma, QuestionDifficulty, QuestionType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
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
  isQuestionEligibleForGame,
  sanitizeQuestionForClient,
} from '../../common/games/game-engine.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class QuestionQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @IsOptional()
  @IsEnum(QuestionType)
  questionType?: QuestionType;

  @IsOptional()
  @IsString()
  includeArchived?: string;
}

class UpsertQuestionDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsUUID()
  productId!: string;

  @IsEnum(QuestionType)
  questionType!: QuestionType;

  @IsEnum(QuestionDifficulty)
  difficulty!: QuestionDifficulty;

  @IsString()
  prompt!: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  educationalObjective?: string;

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
  @Max(100)
  points?: number;

  payload!: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  changeNote?: string;
}

class TransitionQuestionStatusDto {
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

@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertValidProductForQuestion(
    tx: Prisma.TransactionClient,
    productId: string,
    companyId: string | null,
  ) {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product || product.isArchived) {
      throw new BadRequestException('سؤال باید به یک محصول معتبر و فعال متصل باشد.');
    }
    if (companyId && product.companyId && product.companyId !== companyId) {
      throw new ForbiddenException('محصول انتخاب‌شده متعلق به شرکت شما نیست.');
    }
    return product;
  }

  private async isSourceVerificationRequired(companyId: string | null): Promise<boolean> {
    const keys = [
      companyId ? `${companyId}:requireSourceVerification` : null,
      'global:requireSourceVerification',
    ].filter((k): k is string => Boolean(k));
    const setting = await this.prisma.systemSetting.findFirst({
      where: { scopeKey: { in: keys } },
      orderBy: { updatedAt: 'desc' },
    });
    if (!setting) return false;
    return setting.value === true || (setting.value as { enabled?: boolean })?.enabled === true;
  }

  async listQuestions(query: QuestionQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const canViewDrafts = actor.role !== 'employee';

    const where: Prisma.QuestionWhereInput = {
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      ...(query.includeArchived === 'true' && canViewDrafts ? {} : { isArchived: false }),
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      ...(query.questionType ? { questionType: query.questionType } : {}),
      ...(canViewDrafts
        ? query.status
          ? { contentStatus: query.status }
          : {}
        : { contentStatus: ContentStatus.Published }),
      ...(query.search
        ? {
            OR: [
              { prompt: { contains: query.search, mode: 'insensitive' } },
              { contentSource: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy = resolveSafeSort({
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      allowedFields: ['difficulty', 'contentStatus', 'points', 'versionNumber', 'updatedAt', 'createdAt'],
      defaultField: 'updatedAt',
    });

    const [items, total] = await this.prisma.$transaction([
      this.prisma.question.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy,
        include: { product: { select: { id: true, nameFa: true, sku: true, contentStatus: true } } },
      }),
      this.prisma.question.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  /**
   * Employee-safe sanitized question catalog.
   * NEVER exposes correctAnswer, correctOptionIds, matchingPairs[].match, acceptedAnswers, or explanation.
   */
  async listPlayableQuestions(query: QuestionQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = Math.min(100, query.pageSize ?? 20);
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const where: Prisma.QuestionWhereInput = {
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      isArchived: false,
      contentStatus: ContentStatus.Published,
      sourceVerified: true,
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      ...(query.questionType ? { questionType: query.questionType } : {}),
    };

    const records = await this.prisma.question.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });
    const eligible = records.filter(isQuestionEligibleForGame);
    const start = (page - 1) * pageSize;
    const slice = eligible.slice(start, start + pageSize);
    const items = slice.map((q) => {
      const snap = buildQuestionSnapshotFromRecord(q);
      return sanitizeQuestionForClient(snap, `playable:${q.id}`);
    });

    return { items, pagination: buildPaginationMeta(page, pageSize, eligible.length) };
  }

  async createQuestion(dto: UpsertQuestionDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    return this.prisma.$transaction(async (tx) => {
      await this.assertValidProductForQuestion(tx, dto.productId, tenant.companyId);

      const question = await tx.question.create({
        data: {
          companyId: tenant.companyId,
          productId: dto.productId,
          questionType: dto.questionType,
          difficulty: dto.difficulty,
          prompt: dto.prompt.trim(),
          explanation: dto.explanation?.trim() ?? null,
          educationalObjective: dto.educationalObjective?.trim() ?? null,
          contentSource: dto.contentSource?.trim() ?? null,
          sourceVerified: dto.sourceVerified ?? false,
          points: dto.points ?? 10,
          payload: dto.payload as Prisma.InputJsonValue,
          contentStatus: ContentStatus.Draft,
          versionNumber: 1,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });

      await tx.contentVersion.create({
        data: {
          companyId: tenant.companyId,
          entityType: 'Question',
          entityId: question.id,
          questionId: question.id,
          versionNumber: 1,
          action: 'CREATED',
          statusBefore: null,
          statusAfter: ContentStatus.Draft,
          contentSource: question.contentSource,
          sourceVerified: question.sourceVerified,
          changeNote: dto.changeNote ?? 'ایجاد سؤال جدید در وضعیت پیش‌نویس',
          snapshot: question as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: tenant.companyId,
          actorUserId: actor.userId,
          action: 'CREATE_QUESTION',
          entityType: 'Question',
          entityId: question.id,
          summary: `سؤال جدید (${question.questionType}) ایجاد شد`,
        },
      });

      return question;
    });
  }

  async updateQuestion(id: string, dto: UpsertQuestionDto, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.question.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('سؤال یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('ویرایش سؤال شرکت دیگر مجاز نیست.');
      }

      await this.assertValidProductForQuestion(tx, dto.productId, existing.companyId);

      const nextStatus = resolveStatusAfterContentEdit(
        existing.contentStatus as WorkflowStatus,
      ) as ContentStatus;
      const nextVersion = existing.versionNumber + 1;

      const updatedCount = await tx.question.updateMany({
        where: { id, versionNumber: dto.expectedVersion ?? existing.versionNumber },
        data: {
          productId: dto.productId,
          questionType: dto.questionType,
          difficulty: dto.difficulty,
          prompt: dto.prompt.trim(),
          explanation: dto.explanation?.trim() ?? existing.explanation,
          educationalObjective: dto.educationalObjective?.trim() ?? existing.educationalObjective,
          contentSource: dto.contentSource?.trim() ?? existing.contentSource,
          sourceVerified: dto.sourceVerified ?? existing.sourceVerified,
          points: dto.points ?? existing.points,
          payload: dto.payload as Prisma.InputJsonValue,
          contentStatus: nextStatus,
          needsResubmission: existing.contentStatus === ContentStatus.Published || existing.contentStatus === ContentStatus.Approved,
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });
      if (updatedCount.count === 0) {
        throw new ConflictException('تعارض هم‌زمانی: این سؤال هم‌زمان ویرایش شده است.');
      }

      const fresh = await tx.question.findUniqueOrThrow({ where: { id } });
      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'Question',
          entityId: id,
          questionId: id,
          versionNumber: nextVersion,
          action: 'UPDATED',
          statusBefore: existing.contentStatus,
          statusAfter: fresh.contentStatus,
          contentSource: fresh.contentSource,
          sourceVerified: fresh.sourceVerified,
          changeNote: dto.changeNote ?? 'ویرایش سؤال',
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'UPDATE_QUESTION',
          entityType: 'Question',
          entityId: id,
          summary: `سؤال به نسخه ${nextVersion} به‌روزرسانی شد`,
        },
      });

      return fresh;
    });
  }

  async duplicateQuestion(id: string, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.question.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('سؤال یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('کپی سؤال شرکت دیگر مجاز نیست.');
      }
      await this.assertValidProductForQuestion(tx, existing.productId, existing.companyId);

      const copy = await tx.question.create({
        data: {
          companyId: existing.companyId,
          productId: existing.productId,
          questionType: existing.questionType,
          difficulty: existing.difficulty,
          prompt: `${existing.prompt} (کپی)`,
          explanation: existing.explanation,
          educationalObjective: existing.educationalObjective,
          contentSource: existing.contentSource,
          sourceVerified: false,
          payload: existing.payload as Prisma.InputJsonValue,
          points: existing.points,
          contentStatus: ContentStatus.Draft,
          versionNumber: 1,
          createdByUserId: actor.userId,
          updatedByUserId: actor.userId,
        },
      });

      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'Question',
          entityId: copy.id,
          questionId: copy.id,
          versionNumber: 1,
          action: 'DUPLICATED',
          statusAfter: ContentStatus.Draft,
          changeNote: `کپی از سؤال ${id}`,
          snapshot: copy as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'DUPLICATE_QUESTION',
          entityType: 'Question',
          entityId: copy.id,
          summary: `کپی سؤال ایجاد شد از ${id}`,
        },
      });
      return copy;
    });
  }

  async transitionStatus(
    id: string,
    dto: TransitionQuestionStatusDto,
    actor: AuthenticatedPrincipal,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.question.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('سؤال درخواستی یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('تغییر وضعیت سؤال شرکت دیگر مجاز نیست.');
      }

      if (dto.nextStatus === ContentStatus.Published || dto.nextStatus === ContentStatus.Approved) {
        await this.assertValidProductForQuestion(tx, existing.productId, existing.companyId);
      }

      const requireSource = await this.isSourceVerificationRequired(existing.companyId);
      const evaluation = evaluateContentTransition({
        currentStatus: existing.contentStatus as WorkflowStatus,
        nextStatus: dto.nextStatus as WorkflowStatus,
        actorRole: actor.role,
        requireSourceVerification: requireSource,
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
      const updatedCount = await tx.question.updateMany({
        where: { id, versionNumber: dto.expectedVersion ?? existing.versionNumber },
        data: {
          contentStatus: dto.nextStatus,
          reviewComment: dto.comment?.trim() ?? existing.reviewComment,
          needsResubmission: dto.nextStatus === ContentStatus.NeedsRevision,
          isArchived: dto.nextStatus === ContentStatus.Archived,
          ...(dto.nextStatus === ContentStatus.Approved
            ? { approvedAt: now, approvedByUserId: actor.userId }
            : {}),
          ...(dto.nextStatus === ContentStatus.Published ? { publishedAt: now } : {}),
          ...(dto.nextStatus === ContentStatus.Archived ? { archivedAt: now } : {}),
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });
      if (updatedCount.count === 0) {
        throw new ConflictException('تعارض هم‌زمانی در تغییر وضعیت سؤال.');
      }

      const fresh = await tx.question.findUniqueOrThrow({ where: { id } });
      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'Question',
          entityId: id,
          questionId: id,
          versionNumber: nextVersion,
          action: `STATUS_${dto.nextStatus.toUpperCase()}`,
          statusBefore: existing.contentStatus,
          statusAfter: fresh.contentStatus,
          contentSource: fresh.contentSource,
          sourceVerified: fresh.sourceVerified,
          changeNote: dto.comment?.trim() ?? null,
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: `QUESTION_${dto.nextStatus.toUpperCase()}`,
          entityType: 'Question',
          entityId: id,
          summary: `وضعیت سؤال به ${dto.nextStatus} تغییر یافت`,
        },
      });

      return fresh;
    });
  }

  async listVersions(id: string, actor: AuthenticatedPrincipal) {
    const q = await this.prisma.question.findUnique({ where: { id } });
    if (!q) throw new NotFoundException('سؤال یافت نشد.');
    if (!isRecordInTenant(actor, q.companyId)) {
      throw new ForbiddenException('دسترسی غیرمجاز به تاریخچه.');
    }
    return this.prisma.contentVersion.findMany({
      where: { entityType: 'Question', entityId: id },
      orderBy: { versionNumber: 'desc' },
      take: 50,
    });
  }

  async restoreVersion(id: string, targetVersionNumber: number, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.question.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('سؤال یافت نشد.');
      if (!isRecordInTenant(actor, existing.companyId)) {
        throw new ForbiddenException('بازیابی سؤال شرکت دیگر مجاز نیست.');
      }
      const target = await tx.contentVersion.findUnique({
        where: {
          entityType_entityId_versionNumber: {
            entityType: 'Question',
            entityId: id,
            versionNumber: targetVersionNumber,
          },
        },
      });
      if (!target) throw new NotFoundException('نسخه درخواستی یافت نشد.');
      const snap = target.snapshot as Record<string, unknown>;
      const nextVersion = existing.versionNumber + 1;

      const fresh = await tx.question.update({
        where: { id },
        data: {
          prompt: typeof snap.prompt === 'string' ? snap.prompt : existing.prompt,
          explanation: typeof snap.explanation === 'string' ? snap.explanation : existing.explanation,
          contentSource: typeof snap.contentSource === 'string' ? snap.contentSource : existing.contentSource,
          sourceVerified: false,
          contentStatus: ContentStatus.Draft,
          isArchived: false,
          versionNumber: nextVersion,
          updatedByUserId: actor.userId,
        },
      });

      await tx.contentVersion.create({
        data: {
          companyId: existing.companyId,
          entityType: 'Question',
          entityId: id,
          questionId: id,
          versionNumber: nextVersion,
          action: 'RESTORED',
          statusBefore: existing.contentStatus,
          statusAfter: ContentStatus.Draft,
          restoredFromVersion: targetVersionNumber,
          changeNote: `بازیابی از نسخه ${targetVersionNumber}`,
          snapshot: fresh as unknown as Prisma.InputJsonValue,
          authorUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'RESTORE_QUESTION_VERSION',
          entityType: 'Question',
          entityId: id,
          summary: `سؤال از نسخه ${targetVersionNumber} بازیابی شد`,
        },
      });

      return fresh;
    });
  }

  async archiveQuestion(id: string, actor: AuthenticatedPrincipal) {
    return this.transitionStatus(
      id,
      { nextStatus: ContentStatus.Archived, comment: 'بایگانی توسط مدیر' },
      actor,
    );
  }
}

@ApiTags('Questions')
@ApiBearerAuth()
@Controller('questions')
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  @Get()
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver', 'training_manager')
  @ApiOperation({ summary: 'List full question bank records for CMS/admin roles only' })
  listQuestions(@Query() query: QuestionQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.questionsService.listQuestions(query, actor);
  }

  @Get('playable')
  @ApiOperation({ summary: 'List sanitized published questions for employees (zero answer keys)' })
  listPlayableQuestions(@Query() query: QuestionQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.questionsService.listPlayableQuestions(query, actor);
  }

  @Post()
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  createQuestion(@Body() dto: UpsertQuestionDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.questionsService.createQuestion(dto, actor);
  }

  @Put(':id')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  updateQuestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertQuestionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.questionsService.updateQuestion(id, dto, actor);
  }

  @Post(':id/duplicate')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  duplicateQuestion(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.questionsService.duplicateQuestion(id, actor);
  }

  @Patch(':id/status')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  transitionStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionQuestionStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.questionsService.transitionStatus(id, dto, actor);
  }

  @Get(':id/versions')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver', 'training_manager')
  @ApiOperation({ summary: 'List question version history (restricted from employees)' })
  listVersions(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.questionsService.listVersions(id, actor);
  }

  @Post(':id/versions/:versionNumber/restore')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver')
  restoreVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.questionsService.restoreVersion(id, versionNumber, actor);
  }

  @Delete(':id')
  @Roles('super_admin', 'org_admin', 'approver')
  archiveQuestion(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.questionsService.archiveQuestion(id, actor);
  }
}

@Module({
  controllers: [QuestionsController],
  providers: [QuestionsService],
  exports: [QuestionsService],
})
export class QuestionsModule {}
