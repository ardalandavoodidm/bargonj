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
  Post,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CoinTxType, ContentStatus, GameSessionStatus, Prisma, QuestionDifficulty } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  AuthenticatedPrincipal,
  CurrentUser,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ValidatedEnv } from '../../common/env/env.schema';
import {
  buildQuestionSnapshotFromRecord,
  ClientAnswerSubmission,
  computeLevelFromXp,
  computeServerStreak,
  computeSessionRewards,
  DEFAULT_SERVER_SCORING_RULES_V1,
  deterministicShuffle,
  evaluateServerAnswer,
  getServerIsoDate,
  InternalQuestionSnapshot,
  isQuestionEligibleForGame,
  sanitizeQuestionForClient,
  ServerGameModeId,
  ServerScoringRules,
  validateAnswerSubmissionContext,
} from '../../common/games/game-engine.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class CreateGameSessionDto {
  @IsString()
  mode!: ServerGameModeId;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  categorySlug?: string;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  questionCount?: number;
}

class SubmitAnswerDto {
  @IsUUID()
  questionId!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  expectedQuestionVersion?: number;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  selectedOptionId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selectedOptionIds?: string[];

  @IsOptional()
  @IsObject()
  matchingSelections?: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  blankText?: string;
}

const VALID_MODES: ReadonlySet<string> = new Set<ServerGameModeId>([
  'quick_quiz',
  'correct_statements',
  'product_challenge',
  'daily_challenge',
  'smart_review',
]);

@Injectable()
export class GamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<ValidatedEnv, true>,
  ) {}

  private async getActiveScoringRules(): Promise<{
    ruleVersionId: string | null;
    rules: ServerScoringRules;
    realRewardsEnabled: boolean;
  }> {
    const active = await this.prisma.scoringRuleVersion.findFirst({
      where: { isActive: true },
      orderBy: { versionNumber: 'desc' },
    });
    if (!active) {
      return {
        ruleVersionId: null,
        rules: DEFAULT_SERVER_SCORING_RULES_V1,
        realRewardsEnabled: false,
      };
    }
    const merged: ServerScoringRules = {
      ...DEFAULT_SERVER_SCORING_RULES_V1,
      ...(active.rules as Partial<ServerScoringRules>),
      versionNumber: active.versionNumber,
    };
    return {
      ruleVersionId: active.id,
      rules: merged,
      realRewardsEnabled: active.realRewardsEnabled,
    };
  }

  private async resolveDailyChallengeRecord(companyId: string | null, todayIso: string) {
    const eligible = await this.prisma.question.findMany({
      where: {
        contentStatus: ContentStatus.Published,
        isArchived: false,
        sourceVerified: true,
        ...(companyId ? { OR: [{ companyId }, { companyId: null }] } : {}),
      },
      orderBy: { id: 'asc' },
      take: 500,
    });
    const playable = eligible.filter(isQuestionEligibleForGame);
    if (playable.length === 0) return null;

    let hash = 0;
    for (let i = 0; i < todayIso.length; i += 1) {
      hash = (hash * 31 + todayIso.charCodeAt(i)) % 2_147_483_647;
    }
    return playable[Math.abs(hash) % playable.length] ?? playable[0];
  }

  async getDailyChallenge(actor: AuthenticatedPrincipal) {
    const now = new Date();
    const todayIso = getServerIsoDate(now);
    const dailyKey = `daily-${todayIso}`;

    const [existingSession, picked] = await Promise.all([
      this.prisma.gameSession.findUnique({
        where: { userId_dailyChallengeKey: { userId: actor.userId, dailyChallengeKey: dailyKey } },
        select: { id: true, status: true, completedAt: true, accuracyPercent: true, coinsAwarded: true, xpAwarded: true },
      }),
      this.resolveDailyChallengeRecord(actor.companyId ?? null, todayIso),
    ]);

    if (!picked) {
      return {
        dailyChallengeKey: dailyKey,
        serverDate: todayIso,
        available: false,
        alreadyCompleted: Boolean(existingSession?.status === GameSessionStatus.COMPLETED),
        question: null,
      };
    }

    const snapshot = buildQuestionSnapshotFromRecord(picked);
    return {
      dailyChallengeKey: dailyKey,
      serverDate: todayIso,
      available: true,
      alreadyCompleted: existingSession?.status === GameSessionStatus.COMPLETED,
      activeSessionId:
        existingSession?.status === GameSessionStatus.IN_PROGRESS ? existingSession.id : null,
      completedSummary:
        existingSession?.status === GameSessionStatus.COMPLETED ? existingSession : null,
      // STRICT: never expose correctAnswer, correctOptionIds, matchingPairs[].match, or explanation.
      question: sanitizeQuestionForClient(snapshot, `${dailyKey}:${picked.id}`),
    };
  }

  async createSession(
    dto: CreateGameSessionDto,
    idempotencyKeyHeader: string | undefined,
    actor: AuthenticatedPrincipal,
  ) {
    if (!VALID_MODES.has(dto.mode)) {
      throw new BadRequestException('حالت بازی نامعتبر است.');
    }

    const now = new Date();
    const todayIso = getServerIsoDate(now);
    const idempotencyKey =
      idempotencyKeyHeader && idempotencyKeyHeader.trim().length >= 8
        ? `gs:${actor.userId}:${idempotencyKeyHeader.trim()}`
        : null;

    if (idempotencyKey) {
      const existingByKey = await this.prisma.gameSession.findUnique({
        where: { idempotencyKey },
        include: { items: { orderBy: { orderIndex: 'asc' } }, answers: true },
      });
      if (existingByKey) {
        if (existingByKey.userId !== actor.userId) {
          throw new ForbiddenException('دسترسی غیرمجاز به نشست بازی.');
        }
        return this.projectSessionForClient(existingByKey, now);
      }
    }

    const dailyChallengeKey = dto.mode === 'daily_challenge' ? `daily-${todayIso}` : null;
    if (dailyChallengeKey) {
      const existingDaily = await this.prisma.gameSession.findUnique({
        where: { userId_dailyChallengeKey: { userId: actor.userId, dailyChallengeKey } },
        include: { items: { orderBy: { orderIndex: 'asc' } }, answers: true },
      });
      if (existingDaily) {
        if (existingDaily.status === GameSessionStatus.COMPLETED) {
          throw new ConflictException('چالش روزانه امروز قبلاً توسط شما تکمیل شده است.');
        }
        if (existingDaily.status === GameSessionStatus.IN_PROGRESS) {
          return this.projectSessionForClient(existingDaily, now);
        }
      }
    }

    const { ruleVersionId, rules } = await this.getActiveScoringRules();
    const maxSessionMinutes = this.config.get('GAME_SESSION_MAX_MINUTES', { infer: true });
    const timeLimitPerQuestionSec = rules.timerSecondsByMode[dto.mode] ?? null;

    let selectedRecords: Awaited<ReturnType<typeof this.prisma.question.findMany>> = [];

    if (dto.mode === 'daily_challenge') {
      const daily = await this.resolveDailyChallengeRecord(actor.companyId ?? null, todayIso);
      if (!daily) {
        throw new ConflictException('سؤال واجد شرایطی برای چالش روزانه امروز موجود نیست.');
      }
      selectedRecords = [daily];
    } else if (dto.mode === 'smart_review') {
      const dueSchedules = await this.prisma.questionReviewSchedule.findMany({
        where: { userId: actor.userId, nextReviewAt: { lte: now } },
        orderBy: { nextReviewAt: 'asc' },
        take: Math.min(20, dto.questionCount ?? 10),
        include: { question: true },
      });
      selectedRecords = dueSchedules
        .map((s) => s.question)
        .filter(isQuestionEligibleForGame);
      if (selectedRecords.length === 0) {
        throw new ConflictException('در حال حاضر سؤالی در صف مرور هوشمند شما نیست.');
      }
    } else {
      const requestedCount = Math.max(1, Math.min(20, dto.questionCount ?? 5));
      const candidates = await this.prisma.question.findMany({
        where: {
          contentStatus: ContentStatus.Published,
          isArchived: false,
          sourceVerified: true,
          ...(actor.companyId
            ? { OR: [{ companyId: actor.companyId }, { companyId: null }] }
            : {}),
          ...(dto.productId ? { productId: dto.productId } : {}),
          ...(dto.difficulty ? { difficulty: dto.difficulty } : {}),
          ...(dto.categorySlug
            ? { product: { category: { slug: dto.categorySlug } } }
            : {}),
        },
        take: 300,
      });

      const eligible = candidates
        .filter(isQuestionEligibleForGame)
        .filter((q) => {
          const snap = buildQuestionSnapshotFromRecord(q);
          if (dto.mode === 'quick_quiz') return snap.questionType === 'multiple_choice';
          if (dto.mode === 'correct_statements') return snap.questionType === 'select_all';
          return true;
        });

      if (eligible.length < requestedCount) {
        throw new ConflictException(
          `تعداد سؤال‌های منتشرشده و تأییدشده کافی نیست (موجود: ${eligible.length}، درخواستی: ${requestedCount}).`,
        );
      }

      const seed = `${actor.userId}:${now.getTime()}:${idempotencyKey ?? ''}`;
      selectedRecords = deterministicShuffle(eligible, seed).slice(0, requestedCount);
    }

    const expiresAt = new Date(now.getTime() + maxSessionMinutes * 60_000);

    const created = await this.prisma.$transaction(async (tx) => {
      const session = await tx.gameSession.create({
        data: {
          companyId: actor.companyId ?? null,
          userId: actor.userId,
          scoringRuleVersionId: ruleVersionId,
          idempotencyKey,
          dailyChallengeKey,
          mode: dto.mode,
          status: GameSessionStatus.IN_PROGRESS,
          configSnapshot: {
            mode: dto.mode,
            categorySlug: dto.categorySlug ?? null,
            productId: dto.productId ?? null,
            difficulty: dto.difficulty ?? null,
            questionCount: selectedRecords.length,
            scoringRuleVersion: rules.versionNumber,
          } as Prisma.InputJsonValue,
          timeLimitPerQuestionSec,
          totalQuestions: selectedRecords.length,
          startedAt: now,
          lastActivityAt: now,
          expiresAt,
        },
      });

      await tx.gameSessionQuestion.createMany({
        data: selectedRecords.map((q, index) => {
          const snap = buildQuestionSnapshotFromRecord(q);
          const isFirst = index === 0;
          const servedAt = isFirst ? now : null;
          const deadlineAt =
            isFirst && timeLimitPerQuestionSec !== null
              ? new Date(now.getTime() + timeLimitPerQuestionSec * 1000)
              : null;
          return {
            sessionId: session.id,
            questionId: q.id,
            questionVersion: q.versionNumber,
            orderIndex: index,
            questionSnapshot: snap as unknown as Prisma.InputJsonValue,
            servedAt,
            deadlineAt,
          };
        }),
      });

      return tx.gameSession.findUniqueOrThrow({
        where: { id: session.id },
        include: { items: { orderBy: { orderIndex: 'asc' } }, answers: true },
      });
    });

    return this.projectSessionForClient(created, now);
  }

  async getActiveSessions(actor: AuthenticatedPrincipal) {
    const now = new Date();
    // Auto-expire overdue sessions cleanly on server clock.
    await this.prisma.gameSession.updateMany({
      where: {
        userId: actor.userId,
        status: GameSessionStatus.IN_PROGRESS,
        expiresAt: { lt: now },
      },
      data: { status: GameSessionStatus.EXPIRED, lastActivityAt: now },
    });

    const sessions = await this.prisma.gameSession.findMany({
      where: { userId: actor.userId, status: GameSessionStatus.IN_PROGRESS },
      orderBy: { lastActivityAt: 'desc' },
      take: 5,
      include: { items: { orderBy: { orderIndex: 'asc' } }, answers: true },
    });

    return sessions.map((s) => this.projectSessionForClient(s, now));
  }

  async getSession(sessionId: string, actor: AuthenticatedPrincipal) {
    const now = new Date();
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: { items: { orderBy: { orderIndex: 'asc' } }, answers: true },
    });
    if (!session) throw new NotFoundException('نشست بازی یافت نشد.');
    if (session.userId !== actor.userId) {
      throw new ForbiddenException('دسترسی به نشست بازی سایر کاربران مجاز نیست.');
    }

    if (
      session.status === GameSessionStatus.IN_PROGRESS &&
      session.expiresAt &&
      now.getTime() > session.expiresAt.getTime()
    ) {
      const expired = await this.prisma.gameSession.update({
        where: { id: sessionId },
        data: { status: GameSessionStatus.EXPIRED, lastActivityAt: now },
        include: { items: { orderBy: { orderIndex: 'asc' } }, answers: true },
      });
      return this.projectSessionForClient(expired, now);
    }

    return this.projectSessionForClient(session, now);
  }

  async submitAnswer(
    sessionId: string,
    dto: SubmitAnswerDto,
    idempotencyKeyHeader: string | undefined,
    actor: AuthenticatedPrincipal,
  ) {
    const now = new Date();
    const normalizedKey =
      idempotencyKeyHeader && idempotencyKeyHeader.trim().length >= 6
        ? idempotencyKeyHeader.trim()
        : null;

    return this.prisma.$transaction(async (tx) => {
      const session = await tx.gameSession.findUnique({
        where: { id: sessionId },
        include: {
          items: { orderBy: { orderIndex: 'asc' } },
          answers: true,
          scoringRuleVersion: true,
        },
      });
      if (!session) throw new NotFoundException('نشست بازی یافت نشد.');

      const item = session.items.find((i) => i.questionId === dto.questionId);
      const existingAnswer = session.answers.find((a) => a.questionId === dto.questionId);

      const check = validateAnswerSubmissionContext({
        sessionOwnerId: session.userId,
        actorUserId: actor.userId,
        sessionStatus: session.status,
        sessionExpiresAt: session.expiresAt,
        now,
        questionBelongsToSession: Boolean(item),
        expectedQuestionVersion: dto.expectedQuestionVersion,
        actualQuestionVersion: item?.questionVersion ?? 0,
        alreadyAnswered: Boolean(existingAnswer),
        matchingIdempotencyKey: Boolean(
          existingAnswer && normalizedKey && existingAnswer.idempotencyKey === normalizedKey,
        ),
      });

      if (!check.ok) {
        if (check.code === 'FORBIDDEN') throw new ForbiddenException(check.message);
        if (check.code === 'BAD_REQUEST') throw new BadRequestException(check.message);
        throw new ConflictException(check.message);
      }

      if (check.replayExisting && existingAnswer) {
        return {
          replayed: true,
          answer: existingAnswer,
        };
      }

      const rules: ServerScoringRules = session.scoringRuleVersion
        ? {
            ...DEFAULT_SERVER_SCORING_RULES_V1,
            ...(session.scoringRuleVersion.rules as Partial<ServerScoringRules>),
            versionNumber: session.scoringRuleVersion.versionNumber,
          }
        : DEFAULT_SERVER_SCORING_RULES_V1;

      const snapshot = item!.questionSnapshot as unknown as InternalQuestionSnapshot;
      const servedAt = item!.servedAt ?? session.startedAt;

      const answerInput: ClientAnswerSubmission = {
        selectedOptionId: dto.selectedOptionId,
        selectedOptionIds: dto.selectedOptionIds,
        matchingSelections: dto.matchingSelections,
        blankText: dto.blankText,
      };

      const evaluation = evaluateServerAnswer({
        snapshot,
        answer: answerInput,
        servedAt,
        submittedAt: now,
        timeLimitSeconds: session.timeLimitPerQuestionSec,
        rules,
      });

      const savedAnswer = await tx.gameAnswer.create({
        data: {
          sessionId,
          questionId: dto.questionId,
          questionVersion: item!.questionVersion,
          idempotencyKey: normalizedKey,
          isCorrect: evaluation.isCorrect,
          timedOut: evaluation.timedOut,
          responseTimeMs: evaluation.serverElapsedMs,
          basePoints: evaluation.basePoints,
          speedBonus: evaluation.speedBonus,
          earnedPoints: evaluation.earnedPoints,
          selectedAnswer: answerInput as Prisma.InputJsonValue,
          selectedAnswerSummary: evaluation.selectedAnswerSummary,
          correctAnswerSummary: evaluation.correctAnswerSummary,
          statementFeedback: evaluation.statementFeedback?.map(({ id, text, selected, isActuallyCorrect }) => ({ id, text, selected, isActuallyCorrect })) ?? Prisma.JsonNull,
          answeredAt: now,
        },
      });

      // Start server-authoritative clock for the next unanswered question
      const nextItem = session.items.find(
        (i) => i.orderIndex === item!.orderIndex + 1 && !i.servedAt,
      );
      if (nextItem) {
        const nextDeadline =
          session.timeLimitPerQuestionSec !== null
            ? new Date(now.getTime() + session.timeLimitPerQuestionSec * 1000)
            : null;
        await tx.gameSessionQuestion.update({
          where: { id: nextItem.id },
          data: { servedAt: now, deadlineAt: nextDeadline },
        });
      }

      await tx.gameSession.update({
        where: { id: sessionId },
        data: { lastActivityAt: now },
      });

      return {
        replayed: false,
        answer: {
          ...savedAnswer,
          explanation: evaluation.explanation,
        },
      };
    });
  }

  async completeSession(sessionId: string, actor: AuthenticatedPrincipal) {
    const now = new Date();
    const todayIso = getServerIsoDate(now);

    return this.prisma.$transaction(async (tx) => {
      const session = await tx.gameSession.findUnique({
        where: { id: sessionId },
        include: {
          items: { orderBy: { orderIndex: 'asc' } },
          answers: true,
          scoringRuleVersion: true,
        },
      });
      if (!session) throw new NotFoundException('نشست بازی یافت نشد.');
      if (session.userId !== actor.userId) {
        throw new ForbiddenException('دسترسی به نشست بازی سایر کاربران مجاز نیست.');
      }

      // Idempotent replay: return stored snapshot verbatim if already finalized
      if (session.status === GameSessionStatus.COMPLETED && session.resultSnapshot) {
        return { replayed: true, result: session.resultSnapshot };
      }
      if (session.status !== GameSessionStatus.IN_PROGRESS) {
        throw new ConflictException('این نشست بازی منقضی یا لغو شده است و قابل تکمیل نیست.');
      }
      if (session.expiresAt && now.getTime() > session.expiresAt.getTime()) {
        await tx.gameSession.update({
          where: { id: sessionId },
          data: { status: GameSessionStatus.EXPIRED, lastActivityAt: now },
        });
        throw new ConflictException('مهلت نشست بازی به پایان رسیده است.');
      }

      const rules: ServerScoringRules = session.scoringRuleVersion
        ? {
            ...DEFAULT_SERVER_SCORING_RULES_V1,
            ...(session.scoringRuleVersion.rules as Partial<ServerScoringRules>),
            versionNumber: session.scoringRuleVersion.versionNumber,
          }
        : DEFAULT_SERVER_SCORING_RULES_V1;

      const answersByQ = new Map(session.answers.map((a) => [a.questionId, a]));
      // Ensure every question has an evaluation (unanswered items count as timedOut/incorrect)
      const evalRows = session.items.map((item) => {
        const existing = answersByQ.get(item.questionId);
        if (existing) return existing;
        return {
          questionId: item.questionId,
          isCorrect: false,
          basePoints: 0,
          speedBonus: 0,
          earnedPoints: 0,
          responseTimeMs: 0,
          timedOut: true,
        };
      });

      const mode = session.mode as ServerGameModeId;
      const computed = computeSessionRewards(mode, evalRows, rules);
      const totalDurationSec = Math.round(
        session.answers.reduce((acc, a) => acc + a.responseTimeMs, 0) / 1000,
      );

      // Atomic race-safe state lock: ONLY one concurrent /complete request can claim rewardGrantedAt!
      const locked = await tx.gameSession.updateMany({
        where: {
          id: sessionId,
          userId: actor.userId,
          status: GameSessionStatus.IN_PROGRESS,
          rewardGrantedAt: null,
        },
        data: {
          status: GameSessionStatus.COMPLETED,
          correctAnswers: computed.correctCount,
          accuracyPercent: computed.accuracyPercent,
          durationSeconds: totalDurationSec,
          basePointsTotal: computed.basePointsTotal,
          speedBonusTotal: computed.speedBonusTotal,
          totalPoints: computed.totalPoints,
          xpAwarded: computed.totalXp,
          coinsAwarded: computed.totalCoins,
          completedAt: now,
          lastActivityAt: now,
          rewardGrantedAt: now,
        },
      });
      if (locked.count === 0) {
        const fresh = await tx.gameSession.findUniqueOrThrow({ where: { id: sessionId } });
        return { replayed: true, result: fresh.resultSnapshot };
      }

      // Ensure UserLearningProgress row exists
      const progress = await tx.userLearningProgress.upsert({
        where: { userId: actor.userId },
        update: {},
        create: {
          userId: actor.userId,
          totalXp: 0,
          level: 1,
          coinBalance: 0,
          currentStreak: 0,
          longestStreak: 0,
        },
      });

      // Record meaningful server streak day
      await tx.userStreakDate.upsert({
        where: { userId_isoDate: { userId: actor.userId, isoDate: todayIso } },
        update: {},
        create: { userId: actor.userId, isoDate: todayIso },
      });

      const allStreakRows = await tx.userStreakDate.findMany({
        where: { userId: actor.userId },
        select: { isoDate: true },
        orderBy: { isoDate: 'desc' },
        take: 120,
      });
      const streak = computeServerStreak(
        allStreakRows.map((d) => d.isoDate),
        todayIso,
      );

      let coinDelta = 0;
      let xpDelta = 0;
      let runningBalance = progress.coinBalance;

      const grantLedgerOnce = async (params: {
        refId: string;
        txType: CoinTxType;
        coins: number;
        xp: number;
        description: string;
        sourceType: string;
      }) => {
        if (params.coins > 0) {
          const exists = await tx.coinTransaction.findUnique({ where: { referenceId: params.refId } });
          if (!exists) {
            runningBalance += params.coins;
            coinDelta += params.coins;
            await tx.coinTransaction.create({
              data: {
                userId: actor.userId,
                txType: params.txType,
                direction: 'credit',
                amount: params.coins,
                balanceAfter: runningBalance,
                referenceId: params.refId,
                ruleVersionId: session.scoringRuleVersionId,
                description: params.description,
                metadata: { sessionId, mode, ruleVersion: rules.versionNumber } as Prisma.InputJsonValue,
              },
            });
          }
        }
        if (params.xp > 0) {
          const existsXp = await tx.xpEventLedger.findUnique({ where: { referenceId: params.refId } });
          if (!existsXp) {
            xpDelta += params.xp;
            await tx.xpEventLedger.create({
              data: {
                userId: actor.userId,
                sourceType: params.sourceType,
                amount: params.xp,
                referenceId: params.refId,
                ruleVersionId: session.scoringRuleVersionId,
                description: params.description,
              },
            });
          }
        }
      };

      if (mode === 'daily_challenge' && computed.correctCount > 0) {
        await grantLedgerOnce({
          refId: `daily:${session.dailyChallengeKey ?? todayIso}:${actor.userId}`,
          txType: CoinTxType.GAME_REWARD,
          coins: computed.baseCoins,
          xp: computed.baseXp,
          description: `تکمیل صحیح چالش روزانه (${session.dailyChallengeKey ?? todayIso})`,
          sourceType: 'daily_challenge',
        });
      } else {
        if (computed.baseCoins > 0 || computed.baseXp > 0) {
          await grantLedgerOnce({
            refId: `game-base:${sessionId}`,
            txType: CoinTxType.GAME_REWARD,
            coins: computed.baseCoins,
            xp: computed.baseXp,
            description: `تکمیل بازی (${mode}) با ${computed.correctCount} پاسخ صحیح`,
            sourceType: 'game_session',
          });
        }
        if (mode === 'smart_review' && computed.totalQuestions > 0) {
          await grantLedgerOnce({
            refId: `review:${sessionId}`,
            txType: CoinTxType.GAME_REWARD,
            coins: rules.scheduledReviewBonusCoins,
            xp: rules.scheduledReviewBonusXp,
            description: 'پاداش تکمیل مرور هوشمند زمان‌بندی‌شده',
            sourceType: 'smart_review',
          });
        }
        if (computed.accuracyPercent >= 90 && computed.totalQuestions > 0) {
          await grantLedgerOnce({
            refId: `accuracy90:${sessionId}`,
            txType: CoinTxType.GAME_REWARD,
            coins: rules.accuracy90BonusCoins,
            xp: rules.accuracy90BonusXp,
            description: `پاداش دقت بالا (${computed.accuracyPercent}٪)`,
            sourceType: 'accuracy_bonus',
          });
        }
      }

      // Streak milestone rewards (strictly once per user)
      if (streak.currentStreak >= 7) {
        await grantLedgerOnce({
          refId: `streak:7:${actor.userId}`,
          txType: CoinTxType.STREAK_BONUS,
          coins: rules.streak7BonusCoins,
          xp: rules.streak7BonusXp,
          description: 'پاداش پیوستگی ۷ روزه یادگیری',
          sourceType: 'streak_milestone',
        });
      }
      if (streak.currentStreak >= 30) {
        await grantLedgerOnce({
          refId: `streak:30:${actor.userId}`,
          txType: CoinTxType.STREAK_BONUS,
          coins: rules.streak30BonusCoins,
          xp: rules.streak30BonusXp,
          description: 'پاداش پیوستگی ۳۰ روزه یادگیری',
          sourceType: 'streak_milestone',
        });
      }

      // Update spaced repetition schedule atomically
      for (const ans of session.answers) {
        const existingSched = await tx.questionReviewSchedule.findUnique({
          where: { userId_questionId: { userId: actor.userId, questionId: ans.questionId } },
        });
        const nextReps = ans.isCorrect ? (existingSched?.repetitions ?? 0) + 1 : 0;
        const nextIntervalDays = ans.isCorrect
          ? nextReps === 1
            ? 1
            : nextReps === 2
              ? 3
              : Math.min(30, (existingSched?.intervalDays ?? 1) * 2)
          : 1;
        const nextReviewAt = new Date(now.getTime() + nextIntervalDays * 86_400_000);
        await tx.questionReviewSchedule.upsert({
          where: { userId_questionId: { userId: actor.userId, questionId: ans.questionId } },
          update: {
            repetitions: nextReps,
            intervalDays: nextIntervalDays,
            masteryScore: Math.min(100, (existingSched?.masteryScore ?? 0) + (ans.isCorrect ? 20 : -15)),
            lastAnsweredAt: now,
            nextReviewAt,
          },
          create: {
            userId: actor.userId,
            questionId: ans.questionId,
            repetitions: nextReps,
            intervalDays: nextIntervalDays,
            masteryScore: ans.isCorrect ? 20 : 0,
            lastAnsweredAt: now,
            nextReviewAt,
          },
        });
      }

      const nextTotalXp = progress.totalXp + xpDelta;
      const nextLevel = computeLevelFromXp(nextTotalXp, rules.levelThresholds);

      await tx.userLearningProgress.update({
        where: { userId: actor.userId },
        data: {
          coinBalance: runningBalance,
          totalXp: nextTotalXp,
          level: nextLevel,
          currentStreak: streak.currentStreak,
          longestStreak: Math.max(progress.longestStreak, streak.longestStreak),
          questionsAnswered: { increment: session.answers.length },
          correctAnswers: { increment: computed.correctCount },
          lastActiveDate: todayIso,
          lastSessionAt: now,
        },
      });

      const resultSnapshot = {
        sessionId,
        mode,
        completedAt: now.toISOString(),
        scoringRuleVersion: rules.versionNumber,
        ...computed,
        coinsCreditedTotal: coinDelta,
        xpCreditedTotal: xpDelta,
        newCoinBalance: runningBalance,
        newTotalXp: nextTotalXp,
        newLevel: nextLevel,
        currentStreak: streak.currentStreak,
        longestStreak: Math.max(progress.longestStreak, streak.longestStreak),
        durationSeconds: totalDurationSec,
      };

      await tx.gameSession.update({
        where: { id: sessionId },
        data: {
          xpAwarded: xpDelta,
          coinsAwarded: coinDelta,
          resultSnapshot: resultSnapshot as unknown as Prisma.InputJsonValue,
        },
      });

      return { replayed: false, result: resultSnapshot };
    });
  }

  async abandonSession(sessionId: string, actor: AuthenticatedPrincipal) {
    const session = await this.prisma.gameSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new NotFoundException('نشست بازی یافت نشد.');
    if (session.userId !== actor.userId) {
      throw new ForbiddenException('دسترسی به نشست بازی سایر کاربران مجاز نیست.');
    }
    if (session.status !== GameSessionStatus.IN_PROGRESS) {
      return { id: sessionId, status: session.status };
    }
    const updated = await this.prisma.gameSession.update({
      where: { id: sessionId },
      data: { status: GameSessionStatus.ABANDONED, lastActivityAt: new Date() },
      select: { id: true, status: true },
    });
    return updated;
  }

  async getHistory(actor: AuthenticatedPrincipal, query: PaginationQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = { userId: actor.userId, status: GameSessionStatus.COMPLETED };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.gameSession.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { completedAt: 'desc' },
        select: {
          id: true,
          mode: true,
          status: true,
          totalQuestions: true,
          correctAnswers: true,
          accuracyPercent: true,
          durationSeconds: true,
          totalPoints: true,
          xpAwarded: true,
          coinsAwarded: true,
          startedAt: true,
          completedAt: true,
        },
      }),
      this.prisma.gameSession.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  private projectSessionForClient(
    session: {
      id: string;
      mode: string;
      status: GameSessionStatus;
      timeLimitPerQuestionSec: number | null;
      totalQuestions: number;
      startedAt: Date;
      expiresAt: Date | null;
      completedAt: Date | null;
      resultSnapshot: unknown;
      items: Array<{
        orderIndex: number;
        questionId: string;
        questionVersion: number;
        questionSnapshot: unknown;
        servedAt: Date | null;
        deadlineAt: Date | null;
      }>;
      answers: Array<{
        questionId: string;
        isCorrect: boolean;
        timedOut: boolean;
        earnedPoints: number;
        selectedAnswerSummary: string | null;
        correctAnswerSummary: string | null;
      }>;
    },
    now: Date,
  ) {
    const answerByQ = new Map(session.answers.map((a) => [a.questionId, a]));

    return {
      id: session.id,
      mode: session.mode,
      status: session.status,
      serverNow: now.toISOString(),
      startedAt: session.startedAt.toISOString(),
      expiresAt: session.expiresAt?.toISOString() ?? null,
      completedAt: session.completedAt?.toISOString() ?? null,
      timeLimitPerQuestionSec: session.timeLimitPerQuestionSec,
      totalQuestions: session.totalQuestions,
      answeredCount: session.answers.length,
      result: session.status === GameSessionStatus.COMPLETED ? session.resultSnapshot : null,
      questions: session.items.map((item) => {
        const snap = item.questionSnapshot as unknown as InternalQuestionSnapshot;
        const ans = answerByQ.get(item.questionId);
        return {
          orderIndex: item.orderIndex,
          servedAt: item.servedAt?.toISOString() ?? null,
          deadlineAt: item.deadlineAt?.toISOString() ?? null,
          remainingSeconds: item.deadlineAt
            ? Math.max(0, Math.ceil((item.deadlineAt.getTime() - now.getTime()) / 1000))
            : null,
          answered: Boolean(ans),
          // Reveal result strictly ONLY after this question was already submitted
          answerReview: ans ?? null,
          question: sanitizeQuestionForClient(snap, `${session.id}:${item.orderIndex}`),
        };
      }),
    };
  }
}

@ApiTags('Games')
@ApiBearerAuth()
@Controller('games')
export class GamesController {
  constructor(private readonly gamesService: GamesService) {}

  @Get('daily-challenge')
  @ApiOperation({ summary: 'Get sanitized daily challenge question (no answers exposed)' })
  getDailyChallenge(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.gamesService.getDailyChallenge(actor);
  }

  @Post('sessions')
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Start a server-authoritative game session with sanitized questions' })
  createSession(
    @Body() dto: CreateGameSessionDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamesService.createSession(dto, idempotencyKey, actor);
  }

  @Get('sessions/active')
  @ApiOperation({ summary: 'Resume active unfinished game sessions' })
  getActiveSessions(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.gamesService.getActiveSessions(actor);
  }

  @Get('sessions/:id')
  @ApiOperation({ summary: 'Fetch owner game session state and remaining timers' })
  getSession(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamesService.getSession(id, actor);
  }

  @Post('sessions/:id/answers')
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @ApiOperation({ summary: 'Submit and grade a single answer strictly on the server clock' })
  submitAnswer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitAnswerDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamesService.submitAnswer(id, dto, idempotencyKey, actor);
  }

  @Post('sessions/:id/complete')
  @ApiOperation({ summary: 'Finalize session atomically and grant idempotent XP/SoliCoins/streak' })
  completeSession(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamesService.completeSession(id, actor);
  }

  @Post('sessions/:id/abandon')
  @ApiOperation({ summary: 'Abandon an unfinished session without granting rewards' })
  abandonSession(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.gamesService.abandonSession(id, actor);
  }

  @Get('history')
  @ApiOperation({ summary: 'List paginated completed game history for authenticated user' })
  getHistory(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Query() query: PaginationQueryDto,
  ) {
    return this.gamesService.getHistory(actor, query);
  }
}

@Module({
  controllers: [GamesController],
  providers: [GamesService],
  exports: [GamesService],
})
export class GamesModule {}
