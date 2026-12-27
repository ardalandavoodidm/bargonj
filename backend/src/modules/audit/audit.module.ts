import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { resolveReadTenantId } from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class AuditQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsString()
  action?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async listLogs(query: AuditQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const tenant = resolveReadTenantId(actor, query.companyId);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    const where: Prisma.ActivityLogWhereInput = {
      ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(query.search
        ? {
            OR: [
              { action: { contains: query.search, mode: 'insensitive' } },
              { entityType: { contains: query.search, mode: 'insensitive' } },
              { summary: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.activityLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, displayName: true, role: true } } },
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async listEntityVersions(
    entityType: string,
    entityId: string,
    actor: AuthenticatedPrincipal,
  ) {
    const tenant = resolveReadTenantId(actor);
    if (!tenant.ok) throw new ForbiddenException(tenant.message);

    return this.prisma.contentVersion.findMany({
      where: {
        entityType,
        entityId,
        ...(tenant.companyId ? { companyId: tenant.companyId } : {}),
      },
      orderBy: { versionNumber: 'desc' },
      take: 50,
    });
  }
}

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  @Roles('super_admin', 'org_admin', 'approver')
  @ApiOperation({ summary: 'List tenant-scoped immutable audit logs with filtering' })
  listLogs(@Query() query: AuditQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.auditService.listLogs(query, actor);
  }

  @Get('versions/:entityType/:entityId')
  @Roles('super_admin', 'org_admin', 'content_manager', 'approver', 'training_manager')
  @ApiOperation({ summary: 'List version history snapshots for a CMS entity' })
  listVersions(
    @Param('entityType') entityType: string,
    @Param('entityId', ParseUUIDPipe) entityId: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.auditService.listEntityVersions(entityType, entityId, actor);
  }
}

@Module({
  controllers: [AuditController],
  providers: [AuditService],
})
export class AuditModule {}
