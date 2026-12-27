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
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CoinTxType, CompetitionStatus, DuelStatus, Prisma } from '@prisma/client';
import {
  IsArray,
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
import { isRecordInTenant, resolveReadTenantId, resolveWriteTenantId } from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import {
  computeLeagueOutcomes,
  determineDuelWinner,
  rankParticipantsWithTieBreak,
  validateDuelCreation,
  validateDuelTransition,
} from '../../common/phase5/learning-social.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';
import { QueueProducerService } from '../../infrastructure/queue/queue.module';
import { RedisService } from '../../infrastructure/redis/redis.module';
import { NotificationsModule, NotificationsService } from '../notifications/notifications.module';

class CompetitionQueryDto {
  @IsOptional()
  @IsEnum(CompetitionStatus)
  status?: CompetitionStatus;

  @IsOptional()
  @IsUUID()
  companyId?: string;
}

class CreateCompetitionDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(5)
  description!: string;

  @IsString()
  startsAt!: string;

  @IsString()
  endsAt!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  prizePool?: number;

  @IsOptional()
  @IsEnum(CompetitionStatus)
  status?: CompetitionStatus;
}

class CreateDuelDto {
  @IsUUID()
  opponentUserId!: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  questionIds?: string[];

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(120)
  timeLimitSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  rewardCoins?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  rewardXp?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  expiresInHours?: number;
}

class DeclineDuelDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

class SubmitDuelSessionDto {
  @IsUUID()
  gameSessionId!: string;
}

class CreateTeamDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;
}

class CreateLeagueSeasonDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MaxLength(60)
  tier!: string;

  @IsString()
  startsAt!: string;

  @IsString()
  endsAt!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  promotionCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  relegationCount?: number;
}

class CreateCampaignDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @IsString()
  description!: string;

  @IsString()
  startsAt!: string;

  @IsString()
  endsAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  bannerUrl?: string;
}

@Injectable()
export class CompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queue: QueueProducerService,
    private readonly notifications: NotificationsService,
  ) {}

  private async grantIdempotentPrize(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      coins: number;
      xp: number;
      referenceId: string;
      description: string;
    },
  ) {
    if (params.coins <= 0 && params.xp <= 0) return false;

    const alreadyCoin = await tx.coinTransaction.findUnique({
      where: { referenceId: params.referenceId },
    });
    if (alreadyCoin) return false;

    const progress = await tx.userLearningProgress.upsert({
      where: { userId: params.userId },
      update: {},
      create: { userId: params.userId, coinBalance: 0, totalXp: 0, level: 1 },
    });

    const nextCoins = progress.coinBalance + Math.max(0, params.coins);
    const nextXp = progress.totalXp + Math.max(0, params.xp);

    await tx.userLearningProgress.update({
      where: { userId: params.userId },
      data: { coinBalance: nextCoins, totalXp: nextXp },
    });

    if (params.coins > 0) {
      await tx.coinTransaction.create({
        data: {
          userId: params.userId,
          txType: CoinTxType.COMPETITION_PRIZE,
          direction: 'credit',
          amount: params.coins,
          balanceAfter: nextCoins,
          referenceId: params.referenceId,
          description: params.description.slice(0, 280),
        },
      });
    }

    if (params.xp > 0) {
      await tx.xpEventLedger.create({
        data: {
          userId: params.userId,
          sourceType: 'competition_prize',
          amount: params.xp,
          referenceId: `${params.referenceId}:xp`,
          description: params.description.slice(0, 280),
        },
      });
    }

    return true;
  }

  async listCompetitions(query: CompetitionQueryDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.competition.findMany({
      where: {
        ...(tenant.companyId ? { OR: [{ companyId: tenant.companyId }, { companyId: null }] } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { startsAt: 'desc' },
      include: { _count: { select: { participants: true } } },
    });
  }

  async createCompetition(dto: CreateCompetitionDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new BadRequestException('بازه زمانی مسابقه معتبر نیست.');
    }
    return this.prisma.competition.create({
      data: {
        companyId: tenant.companyId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        status: dto.status ?? CompetitionStatus.upcoming,
        startsAt,
        endsAt,
        prizePool: dto.prizePool ?? 0,
      },
    });
  }

  async joinCompetition(competitionId: string, actor: AuthenticatedPrincipal) {
    const comp = await this.prisma.competition.findUnique({ where: { id: competitionId } });
    if (!comp) throw new NotFoundException('مسابقه یافت نشد.');
    if (!isRecordInTenant(actor, comp.companyId)) {
      throw new ForbiddenException('دسترسی به مسابقه شرکت دیگر مجاز نیست.');
    }
    if (comp.status === CompetitionStatus.completed || comp.status === CompetitionStatus.archived) {
      throw new ConflictException('امکان عضویت در مسابقه پایان‌یافته وجود ندارد.');
    }

    const participant = await this.prisma.competitionParticipant.upsert({
      where: {
        competitionId_userId: { competitionId, userId: actor.userId },
      },
      update: {},
      create: {
        competitionId,
        userId: actor.userId,
        score: 0,
        accuracyPercent: 0,
        totalTimeSeconds: 0,
      },
    });

    await this.queue.enqueueLeaderboardRecalc({
      scope: 'competition',
      scopeId: competitionId,
    });
    return participant;
  }

  async settleCompetition(competitionId: string, actor: AuthenticatedPrincipal) {
    const result = await this.prisma.$transaction(async (tx) => {
      const comp = await tx.competition.findUnique({
        where: { id: competitionId },
        include: { participants: true },
      });
      if (!comp) throw new NotFoundException('مسابقه یافت نشد.');
      if (!isRecordInTenant(actor, comp.companyId)) {
        throw new ForbiddenException('تسویه مسابقه شرکت دیگر مجاز نیست.');
      }
      if (comp.prizeDistributedAt) {
        return { alreadySettled: true, settledAt: comp.prizeDistributedAt, winners: [] };
      }

      const claimed = await tx.competition.updateMany({
        where: { id: competitionId, prizeDistributedAt: null },
        data: { prizeDistributedAt: new Date(), status: CompetitionStatus.completed },
      });
      if (claimed.count === 0) {
        throw new ConflictException('این مسابقه هم‌زمان تسویه شده است.');
      }

      const ranked = rankParticipantsWithTieBreak(
        comp.participants.map((p) => ({
          id: p.id,
          userId: p.userId,
          score: p.score,
          accuracyPercent: p.accuracyPercent,
          totalTimeSeconds: p.totalTimeSeconds,
          joinedAt: p.joinedAt,
        })),
      );

      const prizeWeights = [0.5, 0.3, 0.2];
      const winners: Array<{ userId: string; rank: number; prizeCoins: number }> = [];

      for (let i = 0; i < ranked.length; i += 1) {
        const entry = ranked[i];
        const share =
          comp.prizePool > 0 && entry.score > 0 && entry.rank <= 3
            ? Math.floor(comp.prizePool * (prizeWeights[entry.rank - 1] ?? 0))
            : 0;

        await tx.competitionParticipant.update({
          where: { id: entry.id },
          data: {
            rank: entry.rank,
            ...(share > 0 ? { rewardGrantedAt: new Date() } : {}),
          },
        });

        if (share > 0) {
          await this.grantIdempotentPrize(tx, {
            userId: entry.userId,
            coins: share,
            xp: Math.max(20, Math.round(share * 0.5)),
            referenceId: `competition-prize:${competitionId}:${entry.userId}`,
            description: `جایزه رتبه ${entry.rank} در مسابقه «${comp.title}»`,
          });
          winners.push({ userId: entry.userId, rank: entry.rank, prizeCoins: share });
        }
      }

      await tx.leaderboardSnapshot.upsert({
        where: {
          scope_scopeId_periodKey: {
            scope: 'competition',
            scopeId: competitionId,
            periodKey: 'final',
          },
        },
        update: { rows: ranked as unknown as Prisma.InputJsonValue, generatedAt: new Date() },
        create: {
          scope: 'competition',
          scopeId: competitionId,
          periodKey: 'final',
          rows: ranked as unknown as Prisma.InputJsonValue,
        },
      });

      return { alreadySettled: false, totalParticipants: ranked.length, winners };
    });

    if (!result.alreadySettled) {
      await this.redis.invalidatePrefix('leaderboard:competition');
      for (const winner of result.winners) {
        await this.notifications.dispatch({
          userId: winner.userId,
          referenceId: `notif:comp-prize:${competitionId}:${winner.userId}`,
          title: 'تبریک! برنده مسابقه شدید',
          message: `رتبه ${winner.rank} را کسب کردید و ${winner.prizeCoins} سولی‌کوین به کیف پول شما افزوده شد.`,
          category: 'competition',
        });
      }
    }

    return result;
  }

  async getLeaderboards(actor: AuthenticatedPrincipal, companyId?: string) {
    const tenant = resolveReadTenantId(actor, companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const cacheKey = `leaderboard:weekly:${tenant.companyId ?? 'global'}:top50`;
    const cached = await this.redis.getJson<unknown[]>(cacheKey);
    if (cached) return cached;

    const topLearners = await this.prisma.userLearningProgress.findMany({
      where: {
        user: {
          isActive: true,
          ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
        },
      },
      orderBy: [{ totalXp: 'desc' }, { currentStreak: 'desc' }],
      take: 50,
      include: {
        user: {
          select: { id: true, displayName: true, department: true, avatarUrl: true, branchId: true },
        },
      },
    });

    const ranked = topLearners.map((row, idx) => ({
      rank: idx + 1,
      userId: row.userId,
      displayName: row.user.displayName,
      department: row.user.department,
      avatarUrl: row.user.avatarUrl,
      totalXp: row.totalXp,
      level: row.level,
      currentStreak: row.currentStreak,
      accuracyPercent:
        row.questionsAnswered > 0
          ? Math.round((row.correctAnswers / row.questionsAnswered) * 100)
          : 0,
    }));

    await this.redis.setJson(cacheKey, ranked, 60);
    return ranked;
  }

  // ---- Real Duels (Invite, Accept, Decline, Submit Server Session, Forfeit, Expire) ----
  async listDuels(userId: string) {
    return this.prisma.duel.findMany({
      where: {
        OR: [{ challengerUserId: userId }, { opponentUserId: userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: {
        challenger: { select: { id: true, displayName: true, avatarUrl: true, department: true } },
        opponent: { select: { id: true, displayName: true, avatarUrl: true, department: true } },
      },
    });
  }

  async createDuel(dto: CreateDuelDto, actor: AuthenticatedPrincipal) {
    const [challenger, opponent] = await this.prisma.$transaction([
      this.prisma.user.findUnique({ where: { id: actor.userId }, select: { id: true, companyId: true, displayName: true } }),
      this.prisma.user.findUnique({ where: { id: dto.opponentUserId }, select: { id: true, companyId: true, isActive: true } }),
    ]);
    if (!challenger || !opponent || !opponent.isActive) {
      throw new NotFoundException('حریف انتخاب‌شده معتبر یا فعال نیست.');
    }

    const check = validateDuelCreation({
      challengerId: challenger.id,
      opponentId: opponent.id,
      challengerCompanyId: challenger.companyId,
      opponentCompanyId: opponent.companyId,
    });
    if (!check.ok) throw new BadRequestException(check.reason);

    const expiresInHours = dto.expiresInHours ?? 24;
    const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000);

    const duel = await this.prisma.duel.create({
      data: {
        companyId: challenger.companyId,
        challengerUserId: challenger.id,
        opponentUserId: opponent.id,
        status: DuelStatus.pending,
        questionIds: (dto.questionIds ?? []) as Prisma.InputJsonValue,
        timeLimitSeconds: dto.timeLimitSeconds ?? 30,
        rewardCoins: dto.rewardCoins ?? 25,
        rewardXp: dto.rewardXp ?? 40,
        expiresAt,
      },
    });

    await this.notifications.dispatch({
      userId: opponent.id,
      referenceId: `notif:duel-invite:${duel.id}`,
      title: 'دعوت جدید به دوئل دانشی',
      message: `${challenger.displayName} شما را به یک دوئل دانشی دعوت کرده است.`,
      category: 'duel',
    });

    return duel;
  }

  async acceptDuel(duelId: string, actor: AuthenticatedPrincipal) {
    const duel = await this.prisma.duel.findUnique({ where: { id: duelId } });
    if (!duel) throw new NotFoundException('دوئل یافت نشد.');
    if (duel.opponentUserId !== actor.userId) {
      throw new ForbiddenException('تنها کاربر دعوت‌شده می‌تواند دوئل را بپذیرد.');
    }
    if (duel.expiresAt && duel.expiresAt.getTime() < Date.now()) {
      await this.prisma.duel.update({ where: { id: duelId }, data: { status: DuelStatus.expired } });
      throw new ConflictException('مهلت پذیرش این دوئل به پایان رسیده است.');
    }
    const transition = validateDuelTransition(duel.status as 'pending', 'accepted', true);
    if (!transition.ok) throw new ConflictException(transition.reason);

    const updated = await this.prisma.duel.update({
      where: { id: duelId },
      data: { status: DuelStatus.active },
    });

    await this.notifications.dispatch({
      userId: duel.challengerUserId,
      referenceId: `notif:duel-accepted:${duelId}`,
      title: 'دوئل شما پذیرفته شد',
      message: 'حریف شما دعوت دوئل را پذیرفت؛ اکنون می‌توانید مسابقه را آغاز کنید.',
      category: 'duel',
    });

    return updated;
  }

  async declineDuel(duelId: string, dto: DeclineDuelDto, actor: AuthenticatedPrincipal) {
    const duel = await this.prisma.duel.findUnique({ where: { id: duelId } });
    if (!duel) throw new NotFoundException('دوئل یافت نشد.');
    const isParticipant = duel.challengerUserId === actor.userId || duel.opponentUserId === actor.userId;
    const transition = validateDuelTransition(duel.status as 'pending', 'declined', isParticipant);
    if (!transition.ok) throw new ConflictException(transition.reason);

    return this.prisma.duel.update({
      where: { id: duelId },
      data: {
        status: DuelStatus.declined,
        declineReason: dto.reason?.trim() ?? null,
      },
    });
  }

  async submitDuelResult(duelId: string, dto: SubmitDuelSessionDto, actor: AuthenticatedPrincipal) {
    const settled = await this.prisma.$transaction(async (tx) => {
      const duel = await tx.duel.findUnique({ where: { id: duelId } });
      if (!duel) throw new NotFoundException('دوئل یافت نشد.');
      if (duel.status !== DuelStatus.active) {
        throw new ConflictException('این دوئل در وضعیت فعال نیست.');
      }
      const isChallenger = duel.challengerUserId === actor.userId;
      const isOpponent = duel.opponentUserId === actor.userId;
      if (!isChallenger && !isOpponent) {
        throw new ForbiddenException('شما شرکت‌کننده این دوئل نیستید.');
      }
      if ((isChallenger && duel.challengerSubmittedAt) || (isOpponent && duel.opponentSubmittedAt)) {
        throw new ConflictException('نتیجه شما در این دوئل قبلاً ثبت شده است.');
      }

      const session = await tx.gameSession.findUnique({ where: { id: dto.gameSessionId } });
      if (!session || session.userId !== actor.userId || session.status !== 'COMPLETED') {
        throw new BadRequestException('نشست بازی معتبر و تکمیل‌شده متعلق به شما یافت نشد.');
      }

      const nextData = isChallenger
        ? {
            challengerScore: session.totalPoints,
            challengerCorrect: session.correctAnswers,
            challengerTimeSeconds: session.durationSeconds,
            challengerSubmittedAt: new Date(),
          }
        : {
            opponentScore: session.totalPoints,
            opponentCorrect: session.correctAnswers,
            opponentTimeSeconds: session.durationSeconds,
            opponentSubmittedAt: new Date(),
          };

      const updated = await tx.duel.update({
        where: { id: duelId },
        data: nextData,
      });

      if (updated.challengerSubmittedAt && updated.opponentSubmittedAt && !updated.prizeGrantedAt) {
        const outcome = determineDuelWinner({
          challengerId: updated.challengerUserId,
          opponentId: updated.opponentUserId,
          challengerScore: updated.challengerScore,
          opponentScore: updated.opponentScore,
          challengerCorrect: updated.challengerCorrect,
          opponentCorrect: updated.opponentCorrect,
          challengerTimeSeconds: updated.challengerTimeSeconds,
          opponentTimeSeconds: updated.opponentTimeSeconds,
        });

        const finalized = await tx.duel.update({
          where: { id: duelId },
          data: {
            status: DuelStatus.completed,
            winnerUserId: outcome.winnerId,
            completedAt: new Date(),
            prizeGrantedAt: new Date(),
          },
        });

        if (outcome.winnerId) {
          await this.grantIdempotentPrize(tx, {
            userId: outcome.winnerId,
            coins: updated.rewardCoins,
            xp: updated.rewardXp,
            referenceId: `duel-prize:${duelId}:${outcome.winnerId}`,
            description: 'پاداش پیروزی در دوئل دانشی',
          });
        }
        return finalized;
      }

      return updated;
    });

    if (settled.status === DuelStatus.completed && settled.winnerUserId) {
      await this.notifications.dispatch({
        userId: settled.winnerUserId,
        referenceId: `notif:duel-win:${duelId}:${settled.winnerUserId}`,
        title: 'پیروزی در دوئل!',
        message: `شما برنده دوئل شدید و ${settled.rewardCoins} سولی‌کوین دریافت کردید.`,
        category: 'duel',
      });
    }

    return settled;
  }

  async forfeitDuel(duelId: string, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const duel = await tx.duel.findUnique({ where: { id: duelId } });
      if (!duel) throw new NotFoundException('دوئل یافت نشد.');
      const isParticipant = duel.challengerUserId === actor.userId || duel.opponentUserId === actor.userId;
      if (!isParticipant) throw new ForbiddenException('دسترسی به این دوئل مجاز نیست.');
      if (duel.status !== DuelStatus.active && duel.status !== DuelStatus.pending) {
        throw new ConflictException('امکان انصراف از این دوئل وجود ندارد.');
      }

      const outcome = determineDuelWinner({
        challengerId: duel.challengerUserId,
        opponentId: duel.opponentUserId,
        challengerScore: duel.challengerScore,
        opponentScore: duel.opponentScore,
        challengerTimeSeconds: duel.challengerTimeSeconds,
        opponentTimeSeconds: duel.opponentTimeSeconds,
        forfeitedByUserId: actor.userId,
      });

      const finalized = await tx.duel.update({
        where: { id: duelId },
        data: {
          status: DuelStatus.completed,
          winnerUserId: outcome.winnerId,
          declineReason: 'forfeited_by_participant',
          completedAt: new Date(),
          prizeGrantedAt: new Date(),
        },
      });

      if (outcome.winnerId && !duel.prizeGrantedAt) {
        await this.grantIdempotentPrize(tx, {
          userId: outcome.winnerId,
          coins: duel.rewardCoins,
          xp: duel.rewardXp,
          referenceId: `duel-prize:${duelId}:${outcome.winnerId}`,
          description: 'پاداش برد فنی در دوئل (انصراف حریف)',
        });
      }

      return finalized;
    });
  }

  // ---- Teams ----
  async listTeams(actor: AuthenticatedPrincipal, companyId?: string) {
    const tenant = resolveReadTenantId(actor, companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.team.findMany({
      where: {
        isActive: true,
        ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      },
      include: { _count: { select: { members: true } } },
      orderBy: { totalPoints: 'desc' },
    });
  }

  async createTeam(dto: CreateTeamDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.team.create({
      data: {
        companyId: tenant.companyId,
        branchId: dto.branchId ?? null,
        name: dto.name.trim(),
        department: dto.department?.trim() ?? null,
      },
    });
  }

  async joinTeam(teamId: string, actor: AuthenticatedPrincipal) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team || !team.isActive) throw new NotFoundException('تیم یافت نشد.');
    if (!isRecordInTenant(actor, team.companyId)) {
      throw new ForbiddenException('عضویت در تیم شرکت دیگر مجاز نیست.');
    }
    return this.prisma.teamMember.upsert({
      where: { teamId_userId: { teamId, userId: actor.userId } },
      update: {},
      create: { teamId, userId: actor.userId, role: 'member' },
    });
  }

  // ---- League Seasons ----
  async listLeagues(actor: AuthenticatedPrincipal, companyId?: string) {
    const tenant = resolveReadTenantId(actor, companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.leagueSeason.findMany({
      where: tenant.companyId ? { companyId: tenant.companyId } : undefined,
      include: { _count: { select: { members: true } } },
      orderBy: { startsAt: 'desc' },
    });
  }

  async createLeague(dto: CreateLeagueSeasonDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new BadRequestException('بازه زمانی فصل لیگ معتبر نیست.');
    }
    return this.prisma.leagueSeason.create({
      data: {
        companyId: tenant.companyId,
        title: dto.title.trim(),
        tier: dto.tier.trim(),
        startsAt,
        endsAt,
        promotionCount: dto.promotionCount ?? 3,
        relegationCount: dto.relegationCount ?? 3,
      },
    });
  }

  async settleLeagueSeason(seasonId: string, actor?: AuthenticatedPrincipal) {
    const settled = await this.prisma.$transaction(async (tx) => {
      const season = await tx.leagueSeason.findUnique({
        where: { id: seasonId },
        include: { members: true },
      });
      if (!season) throw new NotFoundException('فصل لیگ یافت نشد.');
      if (actor && !isRecordInTenant(actor, season.companyId)) {
        throw new ForbiddenException('تسویه لیگ شرکت دیگر مجاز نیست.');
      }
      if (season.settledAt) {
        return { alreadySettled: true, outcomes: [] };
      }

      const lock = await tx.leagueSeason.updateMany({
        where: { id: seasonId, settledAt: null },
        data: { settledAt: new Date(), isActive: false },
      });
      if (lock.count === 0) {
        return { alreadySettled: true, outcomes: [] };
      }

      const outcomes = computeLeagueOutcomes(
        season.members.map((m) => ({
          id: m.id,
          userId: m.userId,
          score: m.points,
          accuracyPercent: 0,
          totalTimeSeconds: 0,
          joinedAt: season.startsAt,
        })),
        season.promotionCount,
        season.relegationCount,
      );

      for (const entry of outcomes) {
        const rewardCoins = entry.outcome === 'promoted' ? 100 : entry.rank <= 3 && entry.score > 0 ? 50 : 0;
        await tx.leagueMember.update({
          where: { id: entry.id },
          data: {
            finalRank: entry.rank,
            outcome: entry.outcome,
            ...(rewardCoins > 0 ? { rewardGrantedAt: new Date() } : {}),
          },
        });
        if (rewardCoins > 0) {
          await this.grantIdempotentPrize(tx, {
            userId: entry.userId,
            coins: rewardCoins,
            xp: rewardCoins,
            referenceId: `league-prize:${seasonId}:${entry.userId}`,
            description: `پاداش پایان فصل لیگ «${season.title}» (${entry.outcome})`,
          });
        }
      }

      await tx.leaderboardSnapshot.upsert({
        where: {
          scope_scopeId_periodKey: { scope: 'league', scopeId: seasonId, periodKey: 'final' },
        },
        update: { rows: outcomes as unknown as Prisma.InputJsonValue, generatedAt: new Date() },
        create: {
          scope: 'league',
          scopeId: seasonId,
          periodKey: 'final',
          rows: outcomes as unknown as Prisma.InputJsonValue,
        },
      });

      return { alreadySettled: false, outcomes };
    });

    if (!settled.alreadySettled) {
      await this.redis.invalidatePrefix('leaderboard:league');
    }
    return settled;
  }

  // ---- Campaigns ----
  async listCampaigns(actor: AuthenticatedPrincipal, companyId?: string) {
    const tenant = resolveReadTenantId(actor, companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.campaign.findMany({
      where: {
        isActive: true,
        ...(tenant.companyId ? { OR: [{ companyId: tenant.companyId }, { companyId: null }] } : {}),
      },
      orderBy: { startsAt: 'desc' },
    });
  }

  async createCampaign(dto: CreateCampaignDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new BadRequestException('بازه زمانی کمپین معتبر نیست.');
    }
    return this.prisma.campaign.create({
      data: {
        companyId: tenant.companyId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        bannerUrl: dto.bannerUrl?.trim() ?? null,
        startsAt,
        endsAt,
        isActive: true,
      },
    });
  }
}

@ApiTags('Competitions')
@ApiBearerAuth()
@Controller('competitions')
export class CompetitionsController {
  constructor(private readonly competitionsService: CompetitionsService) {}

  @Get()
  @ApiOperation({ summary: 'List organizational competitions' })
  listCompetitions(
    @Query() query: CompetitionQueryDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.listCompetitions(query, actor);
  }

  @Post()
  @Roles('super_admin', 'org_admin', 'training_manager')
  @ApiOperation({ summary: 'Create a real competition' })
  createCompetition(
    @Body() dto: CreateCompetitionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.createCompetition(dto, actor);
  }

  @Post(':id/join')
  @ApiOperation({ summary: 'Join a competition idempotently' })
  joinCompetition(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.joinCompetition(id, actor);
  }

  @Post(':id/settle')
  @Roles('super_admin', 'org_admin', 'training_manager')
  @ApiOperation({ summary: 'Settle competition rankings, snapshot, and idempotent prize payouts' })
  settleCompetition(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.settleCompetition(id, actor);
  }

  @Get('leaderboards')
  @ApiOperation({ summary: 'Get Redis-cached top 50 real leaderboard' })
  getLeaderboards(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query('companyId') companyId?: string,
  ) {
    return this.competitionsService.getLeaderboards(actor, companyId);
  }

  @Get('duels')
  @ApiOperation({ summary: 'List duels for authenticated user' })
  listDuels(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.competitionsService.listDuels(user.userId);
  }

  @Post('duels')
  @ApiOperation({ summary: 'Create a real duel invitation' })
  createDuel(@Body() dto: CreateDuelDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.competitionsService.createDuel(dto, actor);
  }

  @Post('duels/:id/accept')
  @ApiOperation({ summary: 'Accept a duel invitation' })
  acceptDuel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.acceptDuel(id, actor);
  }

  @Post('duels/:id/decline')
  @ApiOperation({ summary: 'Decline a duel invitation' })
  declineDuel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeclineDuelDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.declineDuel(id, dto, actor);
  }

  @Post('duels/:id/submit')
  @ApiOperation({ summary: 'Submit completed server GameSession score to an active duel' })
  submitDuelResult(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitDuelSessionDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.submitDuelResult(id, dto, actor);
  }

  @Post('duels/:id/forfeit')
  @ApiOperation({ summary: 'Withdraw/forfeit an active or pending duel' })
  forfeitDuel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.forfeitDuel(id, actor);
  }

  @Get('teams')
  @ApiOperation({ summary: 'List real organizational teams' })
  listTeams(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query('companyId') companyId?: string,
  ) {
    return this.competitionsService.listTeams(actor, companyId);
  }

  @Post('teams')
  @Roles('super_admin', 'org_admin', 'training_manager')
  @ApiOperation({ summary: 'Create a team' })
  createTeam(@Body() dto: CreateTeamDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.competitionsService.createTeam(dto, actor);
  }

  @Post('teams/:id/join')
  @ApiOperation({ summary: 'Join a team' })
  joinTeam(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.joinTeam(id, actor);
  }

  @Get('leagues')
  @ApiOperation({ summary: 'List league seasons' })
  listLeagues(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query('companyId') companyId?: string,
  ) {
    return this.competitionsService.listLeagues(actor, companyId);
  }

  @Post('leagues')
  @Roles('super_admin', 'org_admin', 'training_manager')
  @ApiOperation({ summary: 'Create a league season' })
  createLeague(
    @Body() dto: CreateLeagueSeasonDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.createLeague(dto, actor);
  }

  @Post('leagues/:id/settle')
  @Roles('super_admin', 'org_admin', 'training_manager')
  @ApiOperation({ summary: 'Settle a league season with promotion/relegation and idempotent rewards' })
  settleLeague(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.settleLeagueSeason(id, actor);
  }

  @Get('campaigns')
  @ApiOperation({ summary: 'List active seasonal campaigns' })
  listCampaigns(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query('companyId') companyId?: string,
  ) {
    return this.competitionsService.listCampaigns(actor, companyId);
  }

  @Post('campaigns')
  @Roles('super_admin', 'org_admin', 'training_manager')
  @ApiOperation({ summary: 'Create a seasonal campaign' })
  createCampaign(
    @Body() dto: CreateCampaignDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.competitionsService.createCampaign(dto, actor);
  }
}

@Module({
  imports: [NotificationsModule],
  controllers: [CompetitionsController],
  providers: [CompetitionsService],
  exports: [CompetitionsService],
})
export class CompetitionsModule {}
