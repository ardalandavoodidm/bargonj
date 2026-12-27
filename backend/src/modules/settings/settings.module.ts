import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import {
  resolveReadTenantId,
  resolveWriteTenantId,
} from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class UpsertSettingDto {
  value!: unknown;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  private buildScopeKey(companyId: string | null | undefined, key: string): string {
    return `${companyId ?? 'global'}:${key.trim()}`;
  }

  async listSettings(companyIdQuery: string | undefined, actor: AuthenticatedPrincipal) {
    const tenant = resolveReadTenantId(actor, companyIdQuery);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    return this.prisma.systemSetting.findMany({
      where: tenant.companyId
        ? { OR: [{ companyId: tenant.companyId }, { companyId: null }] }
        : {},
      orderBy: { key: 'asc' },
    });
  }

  async upsertSetting(key: string, dto: UpsertSettingDto, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, dto.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const scopeKey = this.buildScopeKey(tenant.companyId, key);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.systemSetting.findUnique({ where: { scopeKey } });
      const setting = await tx.systemSetting.upsert({
        where: { scopeKey },
        update: {
          value: dto.value as Prisma.InputJsonValue,
          description: dto.description ?? existing?.description ?? null,
          updatedByUserId: actor.userId,
        },
        create: {
          companyId: tenant.companyId,
          scopeKey,
          key: key.trim(),
          value: dto.value as Prisma.InputJsonValue,
          description: dto.description ?? null,
          updatedByUserId: actor.userId,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId: tenant.companyId,
          actorUserId: actor.userId,
          action: 'UPSERT_SETTING',
          entityType: 'SystemSetting',
          entityId: setting.id,
          summary: `تنظیم «${key}» به‌روزرسانی شد`,
          beforeSnapshot: (existing?.value ?? null) as Prisma.InputJsonValue,
          afterSnapshot: dto.value as Prisma.InputJsonValue,
        },
      });
      return setting;
    });
  }

  async deleteSetting(key: string, companyIdQuery: string | undefined, actor: AuthenticatedPrincipal) {
    const tenant = resolveWriteTenantId(actor, companyIdQuery);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);
    const scopeKey = this.buildScopeKey(tenant.companyId, key);

    const existing = await this.prisma.systemSetting.findUnique({ where: { scopeKey } });
    if (!existing) throw new NotFoundException('تنظیم مورد نظر یافت نشد.');

    await this.prisma.$transaction(async (tx) => {
      await tx.systemSetting.delete({ where: { scopeKey } });
      await tx.activityLog.create({
        data: {
          companyId: tenant.companyId,
          actorUserId: actor.userId,
          action: 'DELETE_SETTING',
          entityType: 'SystemSetting',
          entityId: existing.id,
          summary: `تنظیم «${key}» حذف شد`,
        },
      });
    });
    return { key, deleted: true };
  }
}

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver', 'training_manager')
  @ApiOperation({ summary: 'List tenant-scoped and global system settings' })
  listSettings(
    @Query('companyId') companyId: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.settingsService.listSettings(companyId, actor);
  }

  @Put(':key')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Create or update a tenant-scoped system setting with audit log' })
  upsertSetting(
    @Param('key') key: string,
    @Body() dto: UpsertSettingDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.settingsService.upsertSetting(key, dto, actor);
  }

  @Delete(':key')
  @Roles('super_admin')
  deleteSetting(
    @Param('key') key: string,
    @Query('companyId') companyId: string | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.settingsService.deleteSetting(key, companyId, actor);
  }
}

@Module({
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
