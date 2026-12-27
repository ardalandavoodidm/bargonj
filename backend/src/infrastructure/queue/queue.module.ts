import { InjectQueue, Processor, WorkerHost, BullModule } from '@nestjs/bullmq';
import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job, Queue } from 'bullmq';
import type { ValidatedEnv } from '../../common/env/env.schema';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import {
  AnalyticsAggregationJobPayload,
  AuditExportJobPayload,
  BARGONJ_QUEUES,
  LeaderboardRecalcJobPayload,
  NotificationJobPayload,
} from './queue.constants';

@Injectable()
export class QueueProducerService {
  constructor(
    @InjectQueue(BARGONJ_QUEUES.NOTIFICATIONS)
    private readonly notificationsQueue: Queue<NotificationJobPayload>,
    @InjectQueue(BARGONJ_QUEUES.LEADERBOARDS)
    private readonly leaderboardsQueue: Queue<LeaderboardRecalcJobPayload>,
    @InjectQueue(BARGONJ_QUEUES.ANALYTICS)
    private readonly analyticsQueue: Queue<AnalyticsAggregationJobPayload>,
    @InjectQueue(BARGONJ_QUEUES.AUDIT)
    private readonly auditQueue: Queue<AuditExportJobPayload>,
  ) {}

  async enqueueNotification(payload: NotificationJobPayload): Promise<void> {
    await this.notificationsQueue.add('dispatch', payload, {
      jobId: `notif:${payload.referenceId}`,
      attempts: 4,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 500,
      removeOnFail: 1000,
    });
  }

  async enqueueLeaderboardRecalc(payload: LeaderboardRecalcJobPayload): Promise<void> {
    await this.leaderboardsQueue.add('recalculate', payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 200,
      removeOnFail: 500,
    });
  }

  async enqueueAnalyticsAggregation(payload: AnalyticsAggregationJobPayload): Promise<void> {
    await this.analyticsQueue.add('aggregate', payload, {
      attempts: 3,
      backoff: { type: 'fixed', delay: 10_000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    });
  }

  async enqueueAuditLog(payload: AuditExportJobPayload): Promise<void> {
    await this.auditQueue.add('record', payload, {
      attempts: 5,
      backoff: { type: 'exponential', delay: 1500 },
      removeOnComplete: 1000,
      removeOnFail: 2000,
    });
  }
}

@Processor(BARGONJ_QUEUES.LEADERBOARDS)
export class LeaderboardJobsProcessor extends WorkerHost {
  private readonly logger = new Logger(LeaderboardJobsProcessor.name);

  constructor(private readonly redis: RedisService) {
    super();
  }

  async process(job: Job<LeaderboardRecalcJobPayload>): Promise<{ invalidatedKeys: number }> {
    const scopePrefix = `leaderboard:${job.data.scope}`;
    const invalidatedKeys = await this.redis.invalidatePrefix(scopePrefix);
    this.logger.log(`Leaderboard cache refreshed for ${scopePrefix} (${invalidatedKeys} keys).`);
    return { invalidatedKeys };
  }
}

@Processor(BARGONJ_QUEUES.AUDIT)
export class AuditJobsProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<AuditExportJobPayload>): Promise<void> {
    await this.prisma.activityLog.create({
      data: {
        actorUserId: job.data.actorUserId,
        action: job.data.action,
        entityType: job.data.entityType,
        entityId: job.data.entityId,
        summary: job.data.summary,
        requestId: job.data.requestId ?? null,
      },
    });
  }
}

@Processor(BARGONJ_QUEUES.NOTIFICATIONS)
export class NotificationJobsProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<NotificationJobPayload>): Promise<void> {
    await this.prisma.notification.upsert({
      where: { referenceId: job.data.referenceId },
      update: {},
      create: {
        userId: job.data.userId,
        referenceId: job.data.referenceId,
        title: job.data.title,
        message: job.data.message,
        category: job.data.category,
        isRead: false,
      },
    });
  }
}

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ValidatedEnv, true>) => {
        const redisUrl = new URL(config.get('REDIS_URL', { infer: true }));
        const dbIndex = redisUrl.pathname.replace('/', '');
        return {
          connection: {
            host: redisUrl.hostname,
            port: redisUrl.port ? Number(redisUrl.port) : 6379,
            username: redisUrl.username || undefined,
            password: redisUrl.password || undefined,
            db: dbIndex ? Number(dbIndex) : 0,
            maxRetriesPerRequest: null,
          },
          prefix: `${config.get('REDIS_KEY_PREFIX', { infer: true })}:bull`,
        };
      },
    }),
    BullModule.registerQueue(
      { name: BARGONJ_QUEUES.NOTIFICATIONS },
      { name: BARGONJ_QUEUES.LEADERBOARDS },
      { name: BARGONJ_QUEUES.ANALYTICS },
      { name: BARGONJ_QUEUES.MIGRATION },
      { name: BARGONJ_QUEUES.AUDIT },
    ),
  ],
  providers: [
    QueueProducerService,
    LeaderboardJobsProcessor,
    AuditJobsProcessor,
    NotificationJobsProcessor,
  ],
  exports: [QueueProducerService, BullModule],
})
export class QueueModule {}
