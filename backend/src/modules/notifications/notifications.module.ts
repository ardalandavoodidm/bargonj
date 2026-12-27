import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { NotificationCategory } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { ValidatedEnv } from '../../common/env/env.schema';
import {
  AuthenticatedPrincipal,
  CurrentUser,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  NotificationChannel,
  shouldDeliverNotificationChannel,
  validateInternalWebhookUrl,
} from '../../common/phase5/learning-social.utils';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class NotificationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  unreadOnly?: string;

  @IsOptional()
  @IsEnum(NotificationCategory)
  category?: NotificationCategory;
}

class UpdateNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  smsEnabled?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'ساعت شروع سکوت باید به قالب HH:MM باشد.' })
  quietHoursStart?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'ساعت پایان سکوت باید به قالب HH:MM باشد.' })
  quietHoursEnd?: string | null;

  @IsOptional()
  @IsArray()
  @IsEnum(NotificationCategory, { each: true })
  disabledCategories?: NotificationCategory[];
}

class DispatchNotificationInput {
  userId!: string;
  referenceId!: string;
  title!: string;
  message!: string;
  category!: NotificationCategory;
}

function currentUtcHHMM(now: Date = new Date()): string {
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<ValidatedEnv, true>,
  ) {}

  async listMyNotifications(userId: string, query: NotificationsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = Math.min(100, query.pageSize ?? 20);
    const where = {
      userId,
      ...(query.unreadOnly === 'true' ? { isRead: false } : {}),
      ...(query.category ? { category: query.category } : {}),
    };

    const [items, total, unreadCount] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return {
      items,
      unreadCount,
      pagination: buildPaginationMeta(page, pageSize, total),
    };
  }

  async markRead(notificationId: string, userId: string) {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('اعلان یافت نشد.');
    }
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
  }

  async markAllRead(userId: string) {
    const updated = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { markedCount: updated.count };
  }

  async getPreferences(userId: string) {
    const existing = await this.prisma.userNotificationPreference.findUnique({
      where: { userId },
    });
    return (
      existing ?? {
        userId,
        inAppEnabled: true,
        emailEnabled: false,
        smsEnabled: false,
        quietHoursStart: null,
        quietHoursEnd: null,
        disabledCategories: [] as string[],
      }
    );
  }

  async updatePreferences(userId: string, dto: UpdateNotificationPreferencesDto) {
    const current = await this.getPreferences(userId);
    const nextStart = dto.quietHoursStart !== undefined ? dto.quietHoursStart : current.quietHoursStart;
    const nextEnd = dto.quietHoursEnd !== undefined ? dto.quietHoursEnd : current.quietHoursEnd;
    if ((nextStart && !nextEnd) || (!nextStart && nextEnd)) {
      throw new BadRequestException('برای فعال‌سازی ساعات سکوت، هر دو زمان شروع و پایان الزامی است.');
    }

    return this.prisma.userNotificationPreference.upsert({
      where: { userId },
      update: {
        ...(dto.inAppEnabled !== undefined ? { inAppEnabled: dto.inAppEnabled } : {}),
        ...(dto.emailEnabled !== undefined ? { emailEnabled: dto.emailEnabled } : {}),
        ...(dto.smsEnabled !== undefined ? { smsEnabled: dto.smsEnabled } : {}),
        quietHoursStart: nextStart ?? null,
        quietHoursEnd: nextEnd ?? null,
        ...(dto.disabledCategories !== undefined
          ? { disabledCategories: dto.disabledCategories }
          : {}),
      },
      create: {
        userId,
        inAppEnabled: dto.inAppEnabled ?? true,
        emailEnabled: dto.emailEnabled ?? false,
        smsEnabled: dto.smsEnabled ?? false,
        quietHoursStart: nextStart ?? null,
        quietHoursEnd: nextEnd ?? null,
        disabledCategories: dto.disabledCategories ?? [],
      },
    });
  }

  /**
   * Idempotent notification dispatch respecting user preferences, quiet hours,
   * and optional env-gated SSRF-validated internal SMS/Email webhooks.
   */
  async dispatch(input: DispatchNotificationInput): Promise<{ created: boolean; notificationId?: string }> {
    const pref = await this.getPreferences(input.userId);
    const nowHHMM = currentUtcHHMM();

    const inAppDecision = shouldDeliverNotificationChannel({
      pref,
      category: input.category,
      channel: 'in_app',
      nowHHMM,
    });
    if (!inAppDecision.deliver) {
      return { created: false };
    }

    const existing = await this.prisma.notification.findUnique({
      where: { referenceId: input.referenceId },
    });
    if (existing) {
      return { created: false, notificationId: existing.id };
    }

    const notification = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        referenceId: input.referenceId,
        title: input.title.slice(0, 160),
        message: input.message,
        category: input.category,
        isRead: false,
      },
    });

    await this.prisma.notificationDeliveryLog.create({
      data: {
        notificationId: notification.id,
        channel: 'in_app',
        status: 'sent',
      },
    });

    for (const channel of ['sms', 'email'] as NotificationChannel[]) {
      const decision = shouldDeliverNotificationChannel({
        pref,
        category: input.category,
        channel,
        nowHHMM,
      });
      if (!decision.deliver) {
        if (decision.reason === 'quiet_hours') {
          await this.prisma.notificationDeliveryLog.create({
            data: {
              notificationId: notification.id,
              channel,
              status: 'skipped_quiet_hours',
            },
          });
        }
        continue;
      }
      await this.dispatchOptionalWebhook(notification.id, channel, {
        referenceId: input.referenceId,
        userId: input.userId,
        title: input.title,
        message: input.message,
        category: input.category,
      });
    }

    return { created: true, notificationId: notification.id };
  }

  private async dispatchOptionalWebhook(
    notificationId: string,
    channel: 'sms' | 'email',
    payload: {
      referenceId: string;
      userId: string;
      title: string;
      message: string;
      category: string;
    },
  ) {
    const rawUrl =
      channel === 'sms'
        ? this.config.get('INTERNAL_SMS_WEBHOOK_URL', { infer: true })
        : this.config.get('INTERNAL_EMAIL_WEBHOOK_URL', { infer: true });
    const apiKey =
      channel === 'sms'
        ? this.config.get('INTERNAL_SMS_API_KEY', { infer: true })
        : this.config.get('INTERNAL_EMAIL_API_KEY', { infer: true });

    if (!rawUrl || !rawUrl.trim()) {
      await this.prisma.notificationDeliveryLog.create({
        data: {
          notificationId,
          channel,
          status: 'skipped_unconfigured',
        },
      });
      return;
    }

    const urlCheck = validateInternalWebhookUrl(rawUrl);
    if (!urlCheck.ok) {
      this.logger.warn(`Blocked unsafe ${channel} webhook URL: ${urlCheck.reason}`);
      await this.prisma.notificationDeliveryLog.create({
        data: {
          notificationId,
          channel,
          status: 'failed',
          errorMessage: (urlCheck.reason ?? 'Unsafe webhook URL').slice(0, 280),
        },
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(rawUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { 'X-Webhook-Api-Key': apiKey } : {}),
          },
          body: JSON.stringify({ channel, ...payload }),
          signal: controller.signal,
        });
        await this.prisma.notificationDeliveryLog.create({
          data: {
            notificationId,
            channel,
            status: res.ok ? 'sent' : 'failed',
            providerRef: res.headers.get('x-request-id')?.slice(0, 160) ?? null,
            errorMessage: res.ok ? null : `HTTP ${res.status}`,
          },
        });
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook dispatch error';
      await this.prisma.notificationDeliveryLog.create({
        data: {
          notificationId,
          channel,
          status: 'failed',
          errorMessage: msg.slice(0, 280),
        },
      });
    }
  }
}

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List authenticated user notifications with pagination' })
  @ApiQuery({ name: 'unreadOnly', required: false, enum: ['true', 'false'] })
  listMine(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query() query: NotificationsQueryDto,
  ) {
    return this.notificationsService.listMyNotifications(user.userId, query);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a notification as read' })
  markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedPrincipal,
  ) {
    return this.notificationsService.markRead(id, user.userId);
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read for authenticated user' })
  markAllRead(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.notificationsService.markAllRead(user.userId);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Get user notification channel and quiet-hours preferences' })
  getPreferences(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.notificationsService.getPreferences(user.userId);
  }

  @Put('preferences')
  @ApiOperation({ summary: 'Update user notification preferences and quiet hours' })
  updatePreferences(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.notificationsService.updatePreferences(user.userId, dto);
  }
}

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
