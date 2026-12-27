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
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  computeServerPilotAssessmentScore,
  evaluatePilotReadinessGate,
  sanitizeAnonymousSurveyPayload,
  validatePilotRolloutDecision,
  type RolloutDecisionType,
} from '../../common/qa/qa-pilot.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class CreateFeedbackDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  description!: string;

  @IsIn(['low', 'medium', 'high', 'critical'])
  severity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  moduleKey?: string;
}

class UpdateFeedbackStatusDto {
  @IsIn(['new', 'triaged', 'in_progress', 'resolved', 'closed'])
  status!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminResponse?: string;
}

class UpdateUatScenarioDto {
  @IsIn(['pending', 'passed', 'failed', 'blocked'])
  status!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

class UpdatePilotConfigDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsObject()
  settings!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  changeReason?: string;
}

class UpdateReadinessCheckDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsBoolean()
  passed!: boolean;
}

class EnrollPilotParticipantDto {
  @IsUUID()
  configId!: string;

  @IsUUID()
  userId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  cohort!: string;
}

class SubmitPilotAssessmentDto {
  @IsIn(['pre', 'post'])
  phase!: 'pre' | 'post';

  /**
   * Answers map `{ questionId: selectedAnswer }`.
   * Numeric scores from clients are STRICTLY NOT accepted (forbidNonWhitelisted blocks tampering).
   */
  @IsObject()
  answers!: Record<string, string>;
}

class SubmitAnonymousSurveyDto {
  @IsObject()
  responses!: Record<string, unknown>;
}

enum RolloutDecisionEnum {
  hold = 'hold',
  extend_pilot = 'extend_pilot',
  approve_public_launch = 'approve_public_launch',
  approve_real_rewards = 'approve_real_rewards',
  rollback = 'rollback',
}

class CreateRolloutDecisionDto {
  @IsEnum(RolloutDecisionEnum)
  decision!: RolloutDecisionType;

  @IsString()
  @MinLength(10)
  @MaxLength(1500)
  rationale!: string;
}

@Injectable()
export class QaPilotService {
  constructor(private readonly prisma: PrismaService) {}

  async listFeedback(query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const pageSize = Math.min(100, query.pageSize ?? 20);

    const [items, total] = await this.prisma.$transaction([
      this.prisma.feedbackReport.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.feedbackReport.count(),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async createFeedback(dto: CreateFeedbackDto, actor: AuthenticatedPrincipal) {
    return this.prisma.feedbackReport.create({
      data: {
        reporterUserId: actor.userId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        severity: dto.severity,
        moduleKey: dto.moduleKey?.trim() ?? 'general',
        status: 'new',
      },
    });
  }

  async listMyFeedback(actor: AuthenticatedPrincipal) {
    return this.prisma.feedbackReport.findMany({
      where: { reporterUserId: actor.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async updateFeedbackStatus(id: string, dto: UpdateFeedbackStatusDto, actor: AuthenticatedPrincipal) {
    const existing = await this.prisma.feedbackReport.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('گزارش خطا یافت نشد.');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.feedbackReport.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.adminResponse !== undefined ? { adminResponse: dto.adminResponse.trim() || null } : {}),
        },
      });
      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'UPDATE_FEEDBACK_STATUS',
          entityType: 'FeedbackReport',
          entityId: id,
          summary: `وضعیت گزارش «${existing.title}» به ${dto.status} تغییر یافت`,
        },
      });
      return updated;
    });
  }

  async listUatScenarios() {
    return this.prisma.uatScenario.findMany({
      orderBy: { scenarioCode: 'asc' },
    });
  }

  async updateUatScenario(id: string, dto: UpdateUatScenarioDto, actor: AuthenticatedPrincipal) {
    const existing = await this.prisma.uatScenario.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('سناریو UAT یافت نشد.');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.uatScenario.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() } : {}),
        },
      });
      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'UPDATE_UAT_SCENARIO',
          entityType: 'UatScenario',
          entityId: id,
          summary: `وضعیت سناریو ${existing.scenarioCode} به ${dto.status} تغییر یافت`,
        },
      });
      return updated;
    });
  }

  async getPilotConfig() {
    const config = await this.prisma.pilotConfig.findFirst({
      orderBy: { updatedAt: 'desc' },
      include: {
        readinessChecks: { orderBy: { checkKey: 'asc' } },
        _count: { select: { participants: true } },
      },
    });
    if (!config) return null;
    const rawSettings = (config.settings ?? {}) as Record<string, unknown>;
    const {
      preAssessmentAnswerKey,
      postAssessmentAnswerKey,
      ...publicSettings
    } = rawSettings;
    return {
      ...config,
      settings: {
        ...publicSettings,
        hasPreAnswerKey:
          Boolean(preAssessmentAnswerKey) &&
          typeof preAssessmentAnswerKey === 'object' &&
          Object.keys(preAssessmentAnswerKey as object).length > 0,
        hasPostAnswerKey:
          Boolean(postAssessmentAnswerKey) &&
          typeof postAssessmentAnswerKey === 'object' &&
          Object.keys(postAssessmentAnswerKey as object).length > 0,
      },
      readinessGate: evaluatePilotReadinessGate(config.readinessChecks),
    };
  }

  async updatePilotConfig(dto: UpdatePilotConfigDto, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.pilotConfig.findFirst({ orderBy: { updatedAt: 'desc' } });
      if (!existing) {
        const created = await tx.pilotConfig.create({
          data: {
            name: dto.name?.trim() ?? 'پایلوت کنترل‌شده بارگنج',
            status: 'draft',
            settings: dto.settings as Prisma.InputJsonValue,
          },
        });
        await tx.activityLog.create({
          data: {
            actorUserId: actor.userId,
            action: 'CREATE_PILOT_CONFIG',
            entityType: 'PilotConfig',
            entityId: created.id,
            summary: 'پیکربندی و معیارهای موفقیت پایلوت ایجاد شد',
            afterSnapshot: created.settings as Prisma.InputJsonValue,
          },
        });
        return created;
      }

      const updated = await tx.pilotConfig.update({
        where: { id: existing.id },
        data: {
          ...(dto.name ? { name: dto.name.trim() } : {}),
          settings: dto.settings as Prisma.InputJsonValue,
        },
      });

      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'UPDATE_PILOT_CRITERIA',
          entityType: 'PilotConfig',
          entityId: existing.id,
          summary: dto.changeReason?.trim()
            ? `تغییر معیارهای موفقیت پایلوت: ${dto.changeReason.trim()}`
            : 'معیارهای موفقیت پایلوت به‌روزرسانی شد',
          beforeSnapshot: existing.settings as Prisma.InputJsonValue,
          afterSnapshot: updated.settings as Prisma.InputJsonValue,
        },
      });
      return updated;
    });
  }

  async updateReadinessCheck(
    checkKey: string,
    dto: UpdateReadinessCheckDto,
    actor: AuthenticatedPrincipal,
  ) {
    const config = await this.prisma.pilotConfig.findFirst({ orderBy: { updatedAt: 'desc' } });
    if (!config) throw new NotFoundException('ابتدا پیکربندی پایلوت را ایجاد کنید.');

    return this.prisma.$transaction(async (tx) => {
      const check = await tx.pilotReadinessCheck.upsert({
        where: { configId_checkKey: { configId: config.id, checkKey } },
        update: { title: dto.title.trim(), passed: dto.passed, checkedAt: new Date() },
        create: {
          configId: config.id,
          checkKey,
          title: dto.title.trim(),
          passed: dto.passed,
        },
      });
      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'UPDATE_READINESS_CHECK',
          entityType: 'PilotReadinessCheck',
          entityId: check.id,
          summary: `چک‌لیست آمادگی «${checkKey}» به وضعیت ${dto.passed ? 'passed' : 'failed'} تغییر یافت`,
        },
      });
      return check;
    });
  }

  async activatePilot(actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const config = await tx.pilotConfig.findFirst({
        orderBy: { updatedAt: 'desc' },
        include: { readinessChecks: true },
      });
      if (!config) throw new NotFoundException('پیکربندی پایلوت یافت نشد.');

      const gate = evaluatePilotReadinessGate(config.readinessChecks);
      if (!gate.allowed) {
        throw new ConflictException(gate.reason ?? 'پیش‌نیازهای Readiness Gate تکمیل نشده است.');
      }

      const updated = await tx.pilotConfig.update({
        where: { id: config.id },
        data: { status: 'active' },
      });
      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'ACTIVATE_PILOT',
          entityType: 'PilotConfig',
          entityId: config.id,
          summary: 'پایلوت پس از تأیید کامل Readiness Gate فعال شد',
        },
      });
      return { config: updated, readinessGate: gate };
    });
  }

  async listParticipants() {
    return this.prisma.pilotParticipant.findMany({
      include: { user: { select: { id: true, displayName: true, employeeCode: true, department: true } } },
      orderBy: { enrolledAt: 'desc' },
    });
  }

  async enrollParticipant(dto: EnrollPilotParticipantDto, actor: AuthenticatedPrincipal) {
    const [config, user] = await this.prisma.$transaction([
      this.prisma.pilotConfig.findUnique({ where: { id: dto.configId } }),
      this.prisma.user.findUnique({ where: { id: dto.userId }, select: { id: true, isActive: true } }),
    ]);
    if (!config || !user || !user.isActive) {
      throw new NotFoundException('پیکربندی پایلوت یا کاربر فعال یافت نشد.');
    }

    const participant = await this.prisma.pilotParticipant.upsert({
      where: { configId_userId: { configId: dto.configId, userId: dto.userId } },
      update: { cohort: dto.cohort.trim() },
      create: { configId: dto.configId, userId: dto.userId, cohort: dto.cohort.trim() },
    });
    await this.prisma.activityLog.create({
      data: {
        actorUserId: actor.userId,
        action: 'ENROLL_PILOT_PARTICIPANT',
        entityType: 'PilotParticipant',
        entityId: participant.id,
        summary: `کاربر به گروه آزمایشی ${dto.cohort.trim()} افزوده شد`,
      },
    });
    return participant;
  }

  /**
   * Server-authoritative pre/post pilot assessment scoring.
   * Rejects duplicate attempts per (userId, phase) and never accepts client scores.
   */
  async submitAssessment(dto: SubmitPilotAssessmentDto, actor: AuthenticatedPrincipal) {
    const existingAttempt = await this.prisma.pilotAssessmentAttempt.findUnique({
      where: { userId_phase: { userId: actor.userId, phase: dto.phase } },
    });
    if (existingAttempt) {
      throw new ConflictException(`آزمون مرحله ${dto.phase} قبلاً برای شما ثبت شده است.`);
    }

    const config = await this.prisma.pilotConfig.findFirst({ orderBy: { updatedAt: 'desc' } });
    const settings = (config?.settings ?? {}) as Record<string, unknown>;
    const keySource =
      dto.phase === 'pre'
        ? settings.preAssessmentAnswerKey
        : settings.postAssessmentAnswerKey;
    const answerKey =
      keySource && typeof keySource === 'object' ? (keySource as Record<string, string>) : {};

    if (Object.keys(answerKey).length === 0) {
      throw new BadRequestException('کلید پاسخ آزمون پایلوت توسط مدیر سیستم روی سرور پیکربندی نشده است.');
    }

    const scored = computeServerPilotAssessmentScore({
      submittedAnswers: dto.answers,
      answerKey,
    });

    return this.prisma.pilotAssessmentAttempt.create({
      data: {
        userId: actor.userId,
        phase: dto.phase,
        score: scored.scorePercent,
      },
    });
  }

  /**
   * Strict anonymous survey intake: strips all PII and does NOT persist userId.
   */
  async submitAnonymousSurvey(dto: SubmitAnonymousSurveyDto) {
    const sanitized = sanitizeAnonymousSurveyPayload(dto.responses);
    if (Object.keys(sanitized.responses).length === 0) {
      throw new BadRequestException('پاسخ نظرسنجی خالی است.');
    }
    const saved = await this.prisma.pilotSurveyResponse.create({
      data: {
        anonymousId: sanitized.anonymousId,
        responses: sanitized.responses as Prisma.InputJsonValue,
      },
    });
    return {
      id: saved.id,
      anonymousId: saved.anonymousId,
      submittedAt: saved.submittedAt,
      piiFieldsRemoved: sanitized.strippedKeys.length > 0,
    };
  }

  async listDecisions() {
    return this.prisma.pilotRolloutDecision.findMany({
      orderBy: { decidedAt: 'desc' },
      take: 30,
    });
  }

  async createRolloutDecision(dto: CreateRolloutDecisionDto, actor: AuthenticatedPrincipal) {
    const config = await this.prisma.pilotConfig.findFirst({
      orderBy: { updatedAt: 'desc' },
      include: { readinessChecks: true },
    });
    const gate = config
      ? evaluatePilotReadinessGate(config.readinessChecks)
      : { allowed: false, totalChecks: 0, passedChecks: 0, failedKeys: [] };

    const check = validatePilotRolloutDecision({
      decision: dto.decision,
      rationale: dto.rationale,
      actorRole: actor.role,
      readinessPassed: gate.allowed,
      pilotStatus: config?.status ?? 'draft',
    });
    if (!check.allowed) {
      throw new ForbiddenException(check.reason);
    }

    return this.prisma.$transaction(async (tx) => {
      const decision = await tx.pilotRolloutDecision.create({
        data: {
          decision: dto.decision,
          rationale: dto.rationale.trim(),
          decidedBy: actor.userId,
        },
      });
      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'PILOT_ROLLOUT_DECISION',
          entityType: 'PilotRolloutDecision',
          entityId: decision.id,
          summary: `تصمیم مدیریتی پایلوت ثبت شد: ${dto.decision}`,
        },
      });
      return decision;
    });
  }
}

@ApiTags('QA & Pilot')
@ApiBearerAuth()
@Controller('qa')
export class QaPilotController {
  constructor(private readonly qaPilotService: QaPilotService) {}

  @Get('feedback')
  @Roles('super_admin', 'org_admin', 'approver', 'training_manager')
  @ApiOperation({ summary: 'List QA feedback reports' })
  listFeedback(@Query() query: PaginationQueryDto) {
    return this.qaPilotService.listFeedback(query);
  }

  @Get('feedback/me')
  @ApiOperation({ summary: 'List support tickets submitted by the authenticated user' })
  listMyFeedback(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.qaPilotService.listMyFeedback(actor);
  }

  @Post('feedback')
  @ApiOperation({ summary: 'Submit feedback or bug report' })
  createFeedback(
    @Body() dto: CreateFeedbackDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.qaPilotService.createFeedback(dto, actor);
  }

  @Patch('feedback/:id/status')
  @Roles('super_admin', 'org_admin', 'approver')
  @ApiOperation({ summary: 'Update feedback triage status' })
  updateFeedbackStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeedbackStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.qaPilotService.updateFeedbackStatus(id, dto, actor);
  }

  @Get('uat')
  @Roles('super_admin', 'org_admin', 'approver', 'training_manager')
  @ApiOperation({ summary: 'List UAT scenarios' })
  listUatScenarios() {
    return this.qaPilotService.listUatScenarios();
  }

  @Patch('uat/:id')
  @Roles('super_admin', 'org_admin', 'approver', 'training_manager')
  @ApiOperation({ summary: 'Update UAT scenario execution status' })
  updateUatScenario(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUatScenarioDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.qaPilotService.updateUatScenario(id, dto, actor);
  }

  @Get('pilot/config')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Get active pilot configuration and Readiness Gate evaluation' })
  getPilotConfig() {
    return this.qaPilotService.getPilotConfig();
  }

  @Put('pilot/config')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Update pilot criteria with immutable audit snapshot' })
  updatePilotConfig(
    @Body() dto: UpdatePilotConfigDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.qaPilotService.updatePilotConfig(dto, actor);
  }

  @Put('pilot/readiness-checks/:checkKey')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Update a Readiness Gate checklist item' })
  updateReadinessCheck(
    @Param('checkKey') checkKey: string,
    @Body() dto: UpdateReadinessCheckDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.qaPilotService.updateReadinessCheck(checkKey, dto, actor);
  }

  @Post('pilot/activate')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Activate pilot only when ALL mandatory Readiness Gate checks pass' })
  activatePilot(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.qaPilotService.activatePilot(actor);
  }

  @Get('pilot/participants')
  @Roles('super_admin', 'org_admin', 'training_manager')
  @ApiOperation({ summary: 'List enrolled pilot participants' })
  listParticipants() {
    return this.qaPilotService.listParticipants();
  }

  @Post('pilot/participants')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Enroll a real employee into a controlled pilot cohort' })
  enrollParticipant(
    @Body() dto: EnrollPilotParticipantDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.qaPilotService.enrollParticipant(dto, actor);
  }

  @Post('pilot/assessments')
  @ApiOperation({ summary: 'Submit pilot pre/post answers for server-only scoring (no duplicates)' })
  submitAssessment(
    @Body() dto: SubmitPilotAssessmentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.qaPilotService.submitAssessment(dto, actor);
  }

  @Post('pilot/surveys')
  @ApiOperation({ summary: 'Submit anonymous pilot survey (PII strictly stripped)' })
  submitAnonymousSurvey(@Body() dto: SubmitAnonymousSurveyDto) {
    return this.qaPilotService.submitAnonymousSurvey(dto);
  }

  @Get('pilot/decisions')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'List immutable rollout decisions' })
  listDecisions() {
    return this.qaPilotService.listDecisions();
  }

  @Post('pilot/decisions')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Record rollout decision (public launch & real rewards strictly gated)' })
  createRolloutDecision(
    @Body() dto: CreateRolloutDecisionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.qaPilotService.createRolloutDecision(dto, actor);
  }
}

@Module({
  controllers: [QaPilotController],
  providers: [QaPilotService],
})
export class QaPilotModule {}
