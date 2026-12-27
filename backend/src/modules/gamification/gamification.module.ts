import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CoinTxType, Prisma, RedemptionStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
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
import { ValidatedEnv } from '../../common/env/env.schema';
import {
  canRedeemRewardItem,
  DEFAULT_SERVER_SCORING_RULES_V1,
  reconcileWalletLedger,
  RedemptionWorkflowStatus,
  validateRedemptionTransition,
} from '../../common/games/game-engine.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';
import { QueueProducerService } from '../../infrastructure/queue/queue.module';

class UpdateRedemptionStatusDto {
  @IsEnum(RedemptionStatus)
  nextStatus!: RedemptionStatus;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  note?: string;
}

class WalletAdjustmentDto {
  @IsUUID()
  targetUserId!: string;

  @IsInt()
  amount!: number;

  @IsString()
  @MinLength(5)
  @MaxLength(280)
  reason!: string;
}

class CreateScoringRuleVersionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  label!: string;

  @IsObject()
  rules!: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  realRewardsEnabled?: boolean;
}

@Injectable()
export class GamificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueProducerService,
    private readonly config: ConfigService<ValidatedEnv, true>,
  ) {}

  async getWallet(userId: string) {
    const [progress, recentTransactions, achievements, ruleVersion] =
      await this.prisma.$transaction([
        this.prisma.userLearningProgress.findUnique({ where: { userId } }),
        this.prisma.coinTransaction.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 25,
        }),
        this.prisma.userAchievement.findMany({
          where: { userId },
          include: { badge: true },
          orderBy: { unlockedAt: 'desc' },
        }),
        this.prisma.scoringRuleVersion.findFirst({
          where: { isActive: true },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true, label: true, realRewardsEnabled: true },
        }),
      ]);

    const envRealRewards = this.config.get('REAL_REWARDS_ENABLED', { infer: true });

    return {
      coinBalance: progress?.coinBalance ?? 0,
      totalXp: progress?.totalXp ?? 0,
      level: progress?.level ?? 1,
      currentStreak: progress?.currentStreak ?? 0,
      longestStreak: progress?.longestStreak ?? 0,
      realRewardsEnabled: Boolean(envRealRewards && ruleVersion?.realRewardsEnabled),
      activeRuleVersion: ruleVersion ?? {
        versionNumber: 1,
        label: 'Default v1',
        realRewardsEnabled: false,
      },
      recentTransactions,
      achievements,
    };
  }

  async listRewards(actor: AuthenticatedPrincipal) {
    const envRealRewards = this.config.get('REAL_REWARDS_ENABLED', { infer: true });
    const ruleVersion = await this.prisma.scoringRuleVersion.findFirst({
      where: { isActive: true },
      orderBy: { versionNumber: 'desc' },
      select: { realRewardsEnabled: true },
    });
    const realRewardsActive = Boolean(envRealRewards && ruleVersion?.realRewardsEnabled);

    const items = await this.prisma.rewardCatalogItem.findMany({
      where: {
        isActive: true,
        ...(actor.companyId ? { OR: [{ companyId: actor.companyId }, { companyId: null }] } : {}),
      },
      orderBy: [{ coinCost: 'asc' }, { title: 'asc' }],
    });

    return items.map((item) => ({
      ...item,
      redeemable:
        (!item.isRealReward || realRewardsActive) &&
        (item.stockRemaining === null || item.stockRemaining > 0),
      disabledReason:
        item.isRealReward && !realRewardsActive
          ? 'پاداش‌های واقعی تا تأیید نهایی امنیت و مالی غیرفعال هستند.'
          : item.stockRemaining !== null && item.stockRemaining <= 0
            ? 'موجودی این پاداش به اتمام رسیده است.'
            : null,
    }));
  }

  async listLedger(userId: string, query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = { userId };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.coinTransaction.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.coinTransaction.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async redeemReward(
    rewardId: string,
    idempotencyKey: string | undefined,
    actor: AuthenticatedPrincipal,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length < 8) {
      throw new BadRequestException('هدر Idempotency-Key (حداقل ۸ کاراکتر) برای دریافت جایزه الزامی است.');
    }

    const envRealRewards = this.config.get('REAL_REWARDS_ENABLED', { infer: true });
    const referenceId = `redeem:${actor.userId}:${idempotencyKey.trim()}`;

    const redemption = await this.prisma.$transaction(async (tx) => {
      // Idempotent replay
      const existing = await tx.rewardRedemption.findUnique({ where: { referenceId } });
      if (existing) return existing;

      const [reward, ruleVersion, progress, priorClaims] = await Promise.all([
        tx.rewardCatalogItem.findUnique({ where: { id: rewardId } }),
        tx.scoringRuleVersion.findFirst({
          where: { isActive: true },
          orderBy: { versionNumber: 'desc' },
        }),
        tx.userLearningProgress.findUnique({ where: { userId: actor.userId } }),
        tx.rewardRedemption.count({
          where: {
            userId: actor.userId,
            rewardId,
            status: { notIn: [RedemptionStatus.REJECTED, RedemptionStatus.CANCELLED] },
          },
        }),
      ]);

      if (!reward) throw new NotFoundException('جایزه انتخاب‌شده یافت نشد.');
      if (actor.companyId && reward.companyId && reward.companyId !== actor.companyId) {
        throw new ForbiddenException('دسترسی به پاداش شرکت دیگر مجاز نیست.');
      }

      const check = canRedeemRewardItem({
        isActive: reward.isActive,
        isRealReward: reward.isRealReward,
        envRealRewardsEnabled: envRealRewards,
        ruleVersionRealRewardsEnabled: Boolean(ruleVersion?.realRewardsEnabled),
        stockRemaining: reward.stockRemaining,
        singleClaim: reward.singleClaim,
        alreadyClaimedCount: priorClaims,
        userBalance: progress?.coinBalance ?? 0,
        coinCost: reward.coinCost,
      });

      if (!check.allowed) {
        if (check.code === 'NOT_FOUND') throw new NotFoundException(check.message);
        if (check.code === 'FORBIDDEN') throw new ForbiddenException(check.message);
        throw new ConflictException(check.message);
      }

      // Atomic race-safe stock decrement
      if (reward.stockRemaining !== null) {
        const decrementedStock = await tx.rewardCatalogItem.updateMany({
          where: { id: reward.id, stockRemaining: { gt: 0 } },
          data: { stockRemaining: { decrement: 1 } },
        });
        if (decrementedStock.count === 0) {
          throw new ConflictException('موجودی این جایزه هم‌زمان تکمیل شد.');
        }
      }

      // Atomic race-safe wallet debit (prevents double-spend & negative balance under concurrency!)
      const debited = await tx.userLearningProgress.updateMany({
        where: { userId: actor.userId, coinBalance: { gte: reward.coinCost } },
        data: { coinBalance: { decrement: reward.coinCost } },
      });
      if (debited.count === 0) {
        throw new ConflictException('موجودی سولی‌کوین شما کافی نیست یا هم‌زمان تغییر کرده است.');
      }

      const freshProgress = await tx.userLearningProgress.findUniqueOrThrow({
        where: { userId: actor.userId },
      });

      await tx.coinTransaction.create({
        data: {
          userId: actor.userId,
          txType: CoinTxType.REWARD_REDEMPTION,
          direction: 'debit',
          amount: -reward.coinCost,
          balanceAfter: freshProgress.coinBalance,
          referenceId,
          ruleVersionId: ruleVersion?.id ?? null,
          description: `درخواست دریافت جایزه: ${reward.title}`,
          metadata: { rewardId: reward.id, isRealReward: reward.isRealReward } as Prisma.InputJsonValue,
        },
      });

      return tx.rewardRedemption.create({
        data: {
          userId: actor.userId,
          rewardId: reward.id,
          coinCost: reward.coinCost,
          referenceId,
          status: RedemptionStatus.PENDING_FULFILLMENT,
        },
      });
    });

    await this.queue.enqueueNotification({
      userId: actor.userId,
      title: 'درخواست جایزه ثبت شد',
      message: 'درخواست تبدیل سولی‌کوین شما با موفقیت در صف بررسی ثبت شد.',
      category: 'reward',
      referenceId,
    });

    return redemption;
  }

  async listMyRedemptions(userId: string) {
    return this.prisma.rewardRedemption.findMany({
      where: { userId },
      include: { reward: { select: { title: true, category: true, isRealReward: true } } },
      orderBy: { redeemedAt: 'desc' },
      take: 50,
    });
  }

  async listAllRedemptions(
    query: PaginationQueryDto & { status?: RedemptionStatus },
    actor: AuthenticatedPrincipal,
  ) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.RewardRedemptionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(actor.role !== 'super_admin' && actor.companyId
        ? { user: { companyId: actor.companyId } }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.rewardRedemption.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { redeemedAt: 'desc' },
        include: {
          user: { select: { id: true, displayName: true, employeeCode: true } },
          reward: { select: { id: true, title: true, isRealReward: true, coinCost: true } },
        },
      }),
      this.prisma.rewardRedemption.count({ where }),
    ]);
    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async transitionRedemptionStatus(
    id: string,
    dto: UpdateRedemptionStatusDto,
    actor: AuthenticatedPrincipal,
  ) {
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.rewardRedemption.findUnique({
        where: { id },
        include: {
          reward: true,
          user: { select: { companyId: true } },
        },
      });
      if (!existing) throw new NotFoundException('درخواست جایزه یافت نشد.');
      if (
        actor.role !== 'super_admin' &&
        actor.companyId &&
        existing.user?.companyId &&
        existing.user.companyId !== actor.companyId
      ) {
        throw new ForbiddenException('مدیریت درخواست جایزه شرکت دیگر مجاز نیست.');
      }

      const check = validateRedemptionTransition(
        existing.status as RedemptionWorkflowStatus,
        dto.nextStatus as RedemptionWorkflowStatus,
        dto.note,
      );
      if (!check.allowed) {
        throw new BadRequestException(check.reason ?? 'تغییر وضعیت درخواست مجاز نیست.');
      }

      // Atomic conditional state update prevents double-refund under concurrent admin clicks
      const updatedLock = await tx.rewardRedemption.updateMany({
        where: { id, status: existing.status },
        data: {
          status: dto.nextStatus,
          ...(dto.nextStatus === RedemptionStatus.APPROVED
            ? { approvedByUserId: actor.userId, approvedAt: now }
            : {}),
          ...(dto.nextStatus === RedemptionStatus.REJECTED || dto.nextStatus === RedemptionStatus.CANCELLED
            ? {
                rejectedByUserId: actor.userId,
                rejectedAt: now,
                rejectionReason: dto.note?.trim() ?? null,
              }
            : {}),
          ...(dto.nextStatus === RedemptionStatus.FULFILLED
            ? {
                fulfilledByUserId: actor.userId,
                fulfilledAt: now,
                fulfillmentNote: dto.note?.trim() ?? null,
              }
            : {}),
        },
      });
      if (updatedLock.count === 0) {
        throw new ConflictException('وضعیت این درخواست هم‌زمان توسط مدیر دیگری تغییر کرده است.');
      }

      if (check.shouldRefund) {
        const refundRef = `refund:${existing.referenceId}`;
        const existingRefund = await tx.coinTransaction.findUnique({
          where: { referenceId: refundRef },
        });
        if (!existingRefund) {
          const refunded = await tx.userLearningProgress.update({
            where: { userId: existing.userId },
            data: { coinBalance: { increment: existing.coinCost } },
          });
          await tx.coinTransaction.create({
            data: {
              userId: existing.userId,
              txType: CoinTxType.REDEMPTION_REFUND,
              direction: 'credit',
              amount: existing.coinCost,
              balanceAfter: refunded.coinBalance,
              referenceId: refundRef,
              actorUserId: actor.userId,
              description: `بازگشت سولی‌کوین بابت ${dto.nextStatus === RedemptionStatus.REJECTED ? 'رد' : 'لغو'} درخواست: ${existing.reward.title}`,
              metadata: { redemptionId: id, reason: dto.note?.trim() ?? null } as Prisma.InputJsonValue,
            },
          });
          if (existing.reward.stockRemaining !== null) {
            await tx.rewardCatalogItem.update({
              where: { id: existing.rewardId },
              data: { stockRemaining: { increment: 1 } },
            });
          }
          await tx.rewardRedemption.update({
            where: { id },
            data: { refundReferenceId: refundRef },
          });
        }
      }

      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: `REDEMPTION_${dto.nextStatus}`,
          entityType: 'RewardRedemption',
          entityId: id,
          summary: `وضعیت درخواست جایزه به ${dto.nextStatus} تغییر یافت (${dto.note?.trim() ?? '-'})`,
        },
      });

      return tx.rewardRedemption.findUniqueOrThrow({ where: { id } });
    });
  }

  async createManualAdjustment(
    dto: WalletAdjustmentDto,
    idempotencyKey: string | undefined,
    actor: AuthenticatedPrincipal,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length < 8) {
      throw new BadRequestException('هدر Idempotency-Key برای تراکنش اصلاحی الزامی است.');
    }
    if (dto.amount === 0) {
      throw new BadRequestException('مبلغ تراکنش اصلاحی نمی‌تواند صفر باشد.');
    }
    if (Math.abs(dto.amount) > 100_000) {
      throw new BadRequestException('مبلغ تراکنش اصلاحی از سقف مجاز (۱۰۰٬۰۰۰) بیشتر است.');
    }

    const referenceId = `adj:${actor.userId}:${idempotencyKey.trim()}`;

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.coinTransaction.findUnique({ where: { referenceId } });
      if (existing) return existing;

      const targetUser = await tx.user.findUnique({
        where: { id: dto.targetUserId },
        select: { id: true, companyId: true },
      });
      if (!targetUser) {
        throw new NotFoundException('کاربر مقصد یافت نشد.');
      }
      if (
        actor.role !== 'super_admin' &&
        (!actor.companyId || targetUser.companyId !== actor.companyId)
      ) {
        throw new ForbiddenException('تعدیل کیف پول کاربر شرکت دیگر مجاز نیست.');
      }

      await tx.userLearningProgress.upsert({
        where: { userId: dto.targetUserId },
        update: {},
        create: { userId: dto.targetUserId, coinBalance: 0, totalXp: 0, level: 1 },
      });

      if (dto.amount < 0) {
        const debitAbs = Math.abs(dto.amount);
        const debited = await tx.userLearningProgress.updateMany({
          where: { userId: dto.targetUserId, coinBalance: { gte: debitAbs } },
          data: { coinBalance: { decrement: debitAbs } },
        });
        if (debited.count === 0) {
          throw new ConflictException('موجودی کاربر برای کسر اصلاحی کافی نیست (موجودی منفی مجاز نیست).');
        }
      } else {
        await tx.userLearningProgress.update({
          where: { userId: dto.targetUserId },
          data: { coinBalance: { increment: dto.amount } },
        });
      }

      const fresh = await tx.userLearningProgress.findUniqueOrThrow({
        where: { userId: dto.targetUserId },
      });

      const txRow = await tx.coinTransaction.create({
        data: {
          userId: dto.targetUserId,
          txType: CoinTxType.ADMIN_ADJUSTMENT,
          direction: dto.amount > 0 ? 'credit' : 'debit',
          amount: dto.amount,
          balanceAfter: fresh.coinBalance,
          referenceId,
          actorUserId: actor.userId,
          description: `تراکنش اصلاحی: ${dto.reason.trim()}`,
        },
      });

      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'WALLET_MANUAL_ADJUSTMENT',
          entityType: 'UserLearningProgress',
          entityId: dto.targetUserId,
          summary: `تراکنش اصلاحی ${dto.amount} سولی‌کوین: ${dto.reason.trim()}`,
        },
      });

      return txRow;
    });
  }

  async listScoringRules() {
    return this.prisma.scoringRuleVersion.findMany({
      orderBy: { versionNumber: 'desc' },
      take: 30,
    });
  }

  async createScoringRuleVersion(
    dto: CreateScoringRuleVersionDto,
    actor: AuthenticatedPrincipal,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.scoringRuleVersion.findFirst({
        orderBy: { versionNumber: 'desc' },
      });
      const nextVersion = (latest?.versionNumber ?? 0) + 1;

      await tx.scoringRuleVersion.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });

      const created = await tx.scoringRuleVersion.create({
        data: {
          versionNumber: nextVersion,
          label: dto.label.trim(),
          rules: { ...DEFAULT_SERVER_SCORING_RULES_V1, ...dto.rules } as Prisma.InputJsonValue,
          realRewardsEnabled: Boolean(dto.realRewardsEnabled),
          isActive: true,
          createdByUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'CREATE_SCORING_RULE_VERSION',
          entityType: 'ScoringRuleVersion',
          entityId: created.id,
          summary: `نسخه ${nextVersion} قوانین امتیازدهی فعال شد`,
        },
      });

      return created;
    });
  }

  async runReconciliation(actor: AuthenticatedPrincipal) {
    const progresses = await this.prisma.userLearningProgress.findMany({
      select: { userId: true, coinBalance: true, totalXp: true },
    });

    const discrepancies: Array<{ userId: string; result: ReturnType<typeof reconcileWalletLedger> }> = [];

    for (const p of progresses) {
      const [coinTxs, xpEvents] = await Promise.all([
        this.prisma.coinTransaction.findMany({
          where: { userId: p.userId },
          select: { amount: true, referenceId: true },
        }),
        this.prisma.xpEventLedger.findMany({
          where: { userId: p.userId },
          select: { amount: true, referenceId: true },
        }),
      ]);
      const result = reconcileWalletLedger({
        storedCoinBalance: p.coinBalance,
        storedXpTotal: p.totalXp,
        coinTransactions: coinTxs,
        xpEvents,
      });
      if (!result.balanced) {
        discrepancies.push({ userId: p.userId, result });
      }
    }

    return this.prisma.walletReconciliationReport.create({
      data: {
        executedByUserId: actor.userId,
        usersScanned: progresses.length,
        discrepanciesCnt: discrepancies.length,
        status: discrepancies.length === 0 ? 'BALANCED' : 'DISCREPANCY_FOUND',
        details: { discrepancies } as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async listReconciliationReports() {
    return this.prisma.walletReconciliationReport.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  }
}

@ApiTags('Gamification')
@ApiBearerAuth()
@Controller('gamification')
export class GamificationController {
  constructor(private readonly gamificationService: GamificationService) {}

  @Get('wallet')
  @ApiOperation({ summary: 'Get authenticated employee SoliCoin wallet and badges' })
  getWallet(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.gamificationService.getWallet(user.userId);
  }

  @Get('rewards')
  @ApiOperation({ summary: 'List active reward catalog items' })
  listRewards(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.gamificationService.listRewards(actor);
  }

  @Get('ledger')
  @ApiOperation({ summary: 'List append-only SoliCoin ledger entries' })
  listLedger(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query() query: PaginationQueryDto,
  ) {
    return this.gamificationService.listLedger(user.userId, query);
  }

  @Get('redemptions/me')
  @ApiOperation({ summary: 'List authenticated user reward redemptions' })
  listMyRedemptions(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.gamificationService.listMyRedemptions(user.userId);
  }

  @Post('rewards/:id/redeem')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Redeem reward atomically with idempotent ledger debit' })
  redeemReward(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamificationService.redeemReward(id, idempotencyKey, actor);
  }

  @Get('redemptions')
  @Roles('super_admin', 'org_admin', 'approver')
  listAllRedemptions(
    @Query() query: PaginationQueryDto & { status?: RedemptionStatus },
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamificationService.listAllRedemptions(query, actor);
  }

  @Patch('redemptions/:id/status')
  @Roles('super_admin', 'org_admin', 'approver')
  transitionRedemptionStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRedemptionStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamificationService.transitionRedemptionStatus(id, dto, actor);
  }

  @Post('wallet/adjustments')
  @Roles('super_admin', 'org_admin')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  createManualAdjustment(
    @Body() dto: WalletAdjustmentDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamificationService.createManualAdjustment(dto, idempotencyKey, actor);
  }

  @Get('scoring-rules')
  @Roles('super_admin', 'org_admin', 'training_manager')
  listScoringRules() {
    return this.gamificationService.listScoringRules();
  }

  @Post('scoring-rules')
  @Roles('super_admin')
  createScoringRuleVersion(
    @Body() dto: CreateScoringRuleVersionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamificationService.createScoringRuleVersion(dto, actor);
  }

  @Post('reconcile')
  @Roles('super_admin', 'org_admin')
  runReconciliation(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.gamificationService.runReconciliation(actor);
  }

  @Get('reconcile/reports')
  @Roles('super_admin', 'org_admin')
  listReconciliationReports() {
    return this.gamificationService.listReconciliationReports();
  }
}

@Module({
  controllers: [GamificationController],
  providers: [GamificationService],
  exports: [GamificationService],
})
export class GamificationModule {}
