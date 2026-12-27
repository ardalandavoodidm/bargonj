import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import {
  Controller,
  Injectable,
  Logger,
  Module,
  OnModuleInit,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Job, Queue } from 'bullmq';
import { DuelStatus } from '@prisma/client';
import { ValidatedEnv } from '../../common/env/env.schema';
import { Roles } from '../../common/decorators/auth.decorators';
import {
  AnalyticsAggregationJobPayload,
  BARGONJ_QUEUES,
} from '../../infrastructure/queue/queue.constants';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';
import { CompetitionsModule, CompetitionsService } from '../competitions/competitions.module';
import { NotificationsModule, NotificationsService } from '../notifications/notifications.module';

@Injectable()
export class SchedulerService implements OnModuleInit {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<ValidatedEnv, true>,
    private readonly competitions: CompetitionsService,
    private readonly notifications: NotificationsService,
    @InjectQueue(BARGONJ_QUEUES.ANALYTICS)
    private readonly analyticsQueue: Queue<AnalyticsAggregationJobPayload>,
  ) {}

  async onModuleInit() {
    const enabled = this.config.get('ENABLE_SCHEDULED_JOBS', { infer: true });
    if (!enabled) {
      this.logger.log('Scheduled jobs disabled via ENABLE_SCHEDULED_JOBS=false.');
      return;
    }

    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      await this.analyticsQueue.add(
        'scheduled-maintenance',
        { dateIso: todayIso, task: 'due_reviews' },
        { repeat: { pattern: '0 6 * * *' }, jobId: 'repeat:due-reviews', removeOnComplete: 50 },
      );
      await this.analyticsQueue.add(
        'scheduled-maintenance',
        { dateIso: todayIso, task: 'expire_duels' },
        { repeat: { pattern: '*/30 * * * *' }, jobId: 'repeat:expire-duels', removeOnComplete: 50 },
      );
      await this.analyticsQueue.add(
        'scheduled-maintenance',
        { dateIso: todayIso, task: 'settle_leagues' },
        { repeat: { pattern: '15 * * * *' }, jobId: 'repeat:settle-leagues', removeOnComplete: 50 },
      );
      await this.analyticsQueue.add(
        'scheduled-maintenance',
        { dateIso: todayIso, task: 'daily_rollup' },
        { repeat: { pattern: '30 23 * * *' }, jobId: 'repeat:daily-rollup', removeOnComplete: 50 },
      );
      this.logger.log('Phase 5 BullMQ repeatable scheduled jobs registered.');
    } catch (err) {
      this.logger.warn(
        `Could not register repeatable jobs: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async runMaintenanceCycle() {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);

    const expiredDuels = await this.prisma.duel.updateMany({
      where: {
        status: DuelStatus.pending,
        expiresAt: { lt: now },
      },
      data: { status: DuelStatus.expired },
    });

    const endedLeagues = await this.prisma.leagueSeason.findMany({
      where: {
        isActive: true,
        settledAt: null,
        endsAt: { lte: now },
      },
      select: { id: true },
    });
    let leaguesSettled = 0;
    for (const league of endedLeagues) {
      const res = await this.competitions.settleLeagueSeason(league.id);
      if (!res.alreadySettled) leaguesSettled += 1;
    }

    const dueReviewsByUser = await this.prisma.questionReviewSchedule.groupBy({
      by: ['userId'],
      where: { nextReviewAt: { lte: now } },
      _count: { questionId: true },
    });
    let reviewRemindersSent = 0;
    for (const row of dueReviewsByUser) {
      const res = await this.notifications.dispatch({
        userId: row.userId,
        referenceId: `notif:due-review:${todayIso}:${row.userId}`,
        title: 'زمان مرور دوره‌ای فرارسید',
        message: `${row._count.questionId} سؤال در صف مرور امروز شما آماده است.`,
        category: 'learning',
      });
      if (res.created) reviewRemindersSent += 1;
    }

    const deactivatedCampaigns = await this.prisma.campaign.updateMany({
      where: { isActive: true, endsAt: { lt: now } },
      data: { isActive: false },
    });

    return {
      executedAt: now.toISOString(),
      expiredDuelsCount: expiredDuels.count,
      leaguesSettledCount: leaguesSettled,
      reviewRemindersSent,
      deactivatedCampaignsCount: deactivatedCampaigns.count,
    };
  }
}

@Processor(BARGONJ_QUEUES.ANALYTICS)
export class AnalyticsSchedulerProcessor extends WorkerHost {
  private readonly logger = new Logger(AnalyticsSchedulerProcessor.name);

  constructor(private readonly scheduler: SchedulerService) {
    super();
  }

  async process(job: Job<AnalyticsAggregationJobPayload>) {
    this.logger.log(`Executing analytics/scheduler job: ${job.data.task ?? job.name}`);
    return this.scheduler.runMaintenanceCycle();
  }
}

@ApiTags('Scheduler')
@ApiBearerAuth()
@Controller('scheduler')
export class SchedulerController {
  constructor(private readonly scheduler: SchedulerService) {}

  @Post('run')
  @Roles('super_admin')
  @ApiOperation({ summary: 'Manually trigger Phase 5 maintenance jobs (due reviews, duel expiry, league settlement, campaigns)' })
  runNow() {
    return this.scheduler.runMaintenanceCycle();
  }
}

@Module({
  imports: [CompetitionsModule, NotificationsModule],
  controllers: [SchedulerController],
  providers: [SchedulerService, AnalyticsSchedulerProcessor],
  exports: [SchedulerService],
})
export class SchedulerModule {}
