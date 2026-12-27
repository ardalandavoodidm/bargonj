import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  isRecordInTenant,
  resolveReadTenantId,
  resolveSafeSort,
  resolveWriteTenantId,
} from '../../common/cms/content-workflow.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Roles,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';

class OrgQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  regionId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;
}

class CreateCompanyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  nameFa!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  domain?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  logoUrl?: string;
}

class UpdateCompanyDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  nameFa?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  domain?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  logoUrl?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class CreateBrandDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  nameFa!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  nameEn?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  logoUrl?: string;
}

class CreateRegionDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  nameFa!: string;
}

class CreateBranchDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  regionId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  nameFa!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;
}

class CreateDepartmentDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  nameFa!: string;
}

class CreateOrgUnitDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsUUID()
  branchId!: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  nameFa!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  departmentCode!: string;
}

class CreateJobPositionDto {
  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  titleFa!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  levelRank?: number;
}

class TransferEmployeeDto {
  @IsUUID()
  userId!: string;

  @IsOptional()
  @IsUUID()
  toCompanyId?: string;

  @IsOptional()
  @IsUUID()
  toBranchId?: string;

  @IsOptional()
  @IsUUID()
  toUnitId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  toDepartment?: string;

  @IsOptional()
  @IsUUID()
  toPositionId?: string;

  @IsOptional()
  @IsUUID()
  toManagerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  reason?: string;

  @IsOptional()
  @IsString()
  effectiveDate?: string;
}

@Injectable()
export class OrganizationService {
  constructor(private readonly prisma: PrismaService) {}

  private requireReadTenant(actor: AuthenticatedPrincipal, requestedCompanyId?: string) {
    const resolved = resolveReadTenantId(actor, requestedCompanyId);
    if (!resolved.ok) throw new ForbiddenException(resolved.message);
    return resolved.companyId;
  }

  private requireWriteTenant(actor: AuthenticatedPrincipal, requestedCompanyId?: string): string {
    const resolved = resolveWriteTenantId(actor, requestedCompanyId);
    if (!resolved.ok) throw new ForbiddenException(resolved.message);
    if (!resolved.companyId) {
      throw new BadRequestException('انتخاب شرکت (companyId) برای این عملیات الزامی است.');
    }
    return resolved.companyId;
  }

  // ---- Companies (Tenants) ----
  async listCompanies(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const tenantId = actor.role === 'super_admin' ? undefined : this.requireReadTenant(actor);

    const where: Prisma.CompanyWhereInput = {
      ...(tenantId ? { id: tenantId } : {}),
      ...(query.search
        ? {
            OR: [
              { nameFa: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy = resolveSafeSort({
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      allowedFields: ['nameFa', 'code', 'createdAt', 'updatedAt'],
      defaultField: 'createdAt',
    });

    const [items, total] = await this.prisma.$transaction([
      this.prisma.company.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy,
        include: {
          _count: {
            select: { brands: true, branches: true, departments: true, users: true },
          },
        },
      }),
      this.prisma.company.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async createCompany(dto: CreateCompanyDto, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          code: dto.code.trim().toUpperCase(),
          slug: dto.slug?.trim().toLowerCase() ?? null,
          nameFa: dto.nameFa.trim(),
          nameEn: dto.nameEn?.trim() ?? null,
          domain: dto.domain?.trim().toLowerCase() ?? null,
          logoUrl: dto.logoUrl?.trim() ?? null,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId: company.id,
          actorUserId: actor.userId,
          action: 'CREATE_COMPANY',
          entityType: 'Company',
          entityId: company.id,
          summary: `شرکت جدید ثبت شد: ${company.nameFa}`,
          afterSnapshot: company as unknown as Prisma.InputJsonValue,
        },
      });
      return company;
    });
  }

  async updateCompany(id: string, dto: UpdateCompanyDto, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.company.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('شرکت درخواستی یافت نشد.');
      const updated = await tx.company.update({
        where: { id },
        data: {
          ...(dto.nameFa !== undefined ? { nameFa: dto.nameFa.trim() } : {}),
          ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
          ...(dto.domain !== undefined ? { domain: dto.domain.trim().toLowerCase() } : {}),
          ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl.trim() } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });
      await tx.activityLog.create({
        data: {
          companyId: updated.id,
          actorUserId: actor.userId,
          action: 'UPDATE_COMPANY',
          entityType: 'Company',
          entityId: updated.id,
          summary: `مشخصات شرکت به‌روزرسانی شد: ${updated.nameFa}`,
          beforeSnapshot: existing as unknown as Prisma.InputJsonValue,
          afterSnapshot: updated as unknown as Prisma.InputJsonValue,
        },
      });
      return updated;
    });
  }

  // ---- Brands ----
  async listBrands(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireReadTenant(actor, query.companyId);
    const where: Prisma.BrandWhereInput = {
      ...(companyId ? { companyId } : {}),
      ...(query.search ? { nameFa: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const items = await this.prisma.brand.findMany({ where, orderBy: { nameFa: 'asc' } });
    return items;
  }

  async createBrand(dto: CreateBrandDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireWriteTenant(actor, dto.companyId);
    return this.prisma.$transaction(async (tx) => {
      const brand = await tx.brand.create({
        data: {
          companyId,
          code: dto.code.trim().toUpperCase(),
          nameFa: dto.nameFa.trim(),
          nameEn: dto.nameEn?.trim() ?? null,
          description: dto.description?.trim() ?? null,
          logoUrl: dto.logoUrl?.trim() ?? null,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId,
          actorUserId: actor.userId,
          action: 'CREATE_BRAND',
          entityType: 'Brand',
          entityId: brand.id,
          summary: `برند جدید ثبت شد: ${brand.nameFa}`,
        },
      });
      return brand;
    });
  }

  async deleteBrand(id: string, actor: AuthenticatedPrincipal) {
    const existing = await this.prisma.brand.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('برند یافت نشد.');
    if (!isRecordInTenant(actor, existing.companyId)) {
      throw new ForbiddenException('حذف برند متعلق به شرکت دیگر مجاز نیست.');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.brand.update({ where: { id }, data: { isActive: false } });
      await tx.activityLog.create({
        data: {
          companyId: existing.companyId,
          actorUserId: actor.userId,
          action: 'ARCHIVE_BRAND',
          entityType: 'Brand',
          entityId: id,
          summary: `برند غیرفعال شد: ${existing.nameFa}`,
        },
      });
      return { id, isActive: false };
    });
  }

  // ---- Regions ----
  async listRegions(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireReadTenant(actor, query.companyId);
    return this.prisma.region.findMany({
      where: { ...(companyId ? { companyId } : {}) },
      include: { _count: { select: { branches: true } } },
      orderBy: { nameFa: 'asc' },
    });
  }

  async createRegion(dto: CreateRegionDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireWriteTenant(actor, dto.companyId);
    return this.prisma.$transaction(async (tx) => {
      const region = await tx.region.create({
        data: { companyId, code: dto.code.trim().toUpperCase(), nameFa: dto.nameFa.trim() },
      });
      await tx.activityLog.create({
        data: {
          companyId,
          actorUserId: actor.userId,
          action: 'CREATE_REGION',
          entityType: 'Region',
          entityId: region.id,
          summary: `منطقه جدید ثبت شد: ${region.nameFa}`,
        },
      });
      return region;
    });
  }

  // ---- Branches ----
  async listBranches(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireReadTenant(actor, query.companyId);
    return this.prisma.branch.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        ...(query.regionId ? { regionId: query.regionId } : {}),
      },
      include: {
        region: { select: { id: true, nameFa: true, code: true } },
        _count: { select: { units: true, users: true } },
      },
      orderBy: { nameFa: 'asc' },
    });
  }

  async createBranch(dto: CreateBranchDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireWriteTenant(actor, dto.companyId);
    if (dto.regionId) {
      const region = await this.prisma.region.findUnique({ where: { id: dto.regionId } });
      if (!region || region.companyId !== companyId) {
        throw new BadRequestException('منطقه انتخاب‌شده به این شرکت تعلق ندارد.');
      }
    }
    return this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.create({
        data: {
          companyId,
          regionId: dto.regionId ?? null,
          code: dto.code.trim().toUpperCase(),
          nameFa: dto.nameFa.trim(),
          city: dto.city?.trim() ?? null,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId,
          actorUserId: actor.userId,
          action: 'CREATE_BRANCH',
          entityType: 'Branch',
          entityId: branch.id,
          summary: `شعبه جدید ثبت شد: ${branch.nameFa}`,
        },
      });
      return branch;
    });
  }

  // ---- Departments ----
  async listDepartments(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireReadTenant(actor, query.companyId);
    return this.prisma.department.findMany({
      where: { ...(companyId ? { companyId } : {}) },
      include: {
        parent: { select: { id: true, nameFa: true } },
        _count: { select: { units: true, positions: true } },
      },
      orderBy: { nameFa: 'asc' },
    });
  }

  async createDepartment(dto: CreateDepartmentDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireWriteTenant(actor, dto.companyId);
    if (dto.parentId) {
      const parent = await this.prisma.department.findUnique({ where: { id: dto.parentId } });
      if (!parent || parent.companyId !== companyId) {
        throw new BadRequestException('دپارتمان بالادستی معتبر نیست.');
      }
    }
    return this.prisma.$transaction(async (tx) => {
      const dept = await tx.department.create({
        data: {
          companyId,
          parentId: dto.parentId ?? null,
          code: dto.code.trim().toLowerCase(),
          nameFa: dto.nameFa.trim(),
        },
      });
      await tx.activityLog.create({
        data: {
          companyId,
          actorUserId: actor.userId,
          action: 'CREATE_DEPARTMENT',
          entityType: 'Department',
          entityId: dept.id,
          summary: `دپارتمان جدید ثبت شد: ${dept.nameFa}`,
        },
      });
      return dept;
    });
  }

  // ---- Org Units ----
  async listUnits(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireReadTenant(actor, query.companyId);
    return this.prisma.orgUnit.findMany({
      where: {
        ...(companyId ? { OR: [{ companyId }, { branch: { companyId } }] } : {}),
        ...(query.branchId ? { branchId: query.branchId } : {}),
      },
      include: {
        branch: { select: { id: true, nameFa: true, code: true } },
        department: { select: { id: true, nameFa: true, code: true } },
      },
      orderBy: { nameFa: 'asc' },
    });
  }

  async createUnit(dto: CreateOrgUnitDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireWriteTenant(actor, dto.companyId);
    const branch = await this.prisma.branch.findUnique({ where: { id: dto.branchId } });
    if (!branch || branch.companyId !== companyId) {
      throw new BadRequestException('شعبه انتخاب‌شده متعلق به این شرکت نیست.');
    }
    if (dto.departmentId) {
      const dept = await this.prisma.department.findUnique({ where: { id: dto.departmentId } });
      if (!dept || dept.companyId !== companyId) {
        throw new BadRequestException('دپارتمان انتخاب‌شده متعلق به این شرکت نیست.');
      }
    }
    return this.prisma.$transaction(async (tx) => {
      const unit = await tx.orgUnit.create({
        data: {
          companyId,
          branchId: dto.branchId,
          departmentId: dto.departmentId ?? null,
          code: dto.code.trim().toUpperCase(),
          nameFa: dto.nameFa.trim(),
          departmentCode: dto.departmentCode.trim().toLowerCase(),
        },
      });
      await tx.activityLog.create({
        data: {
          companyId,
          actorUserId: actor.userId,
          action: 'CREATE_ORG_UNIT',
          entityType: 'OrgUnit',
          entityId: unit.id,
          summary: `واحد سازمانی ثبت شد: ${unit.nameFa}`,
        },
      });
      return unit;
    });
  }

  // ---- Job Positions ----
  async listPositions(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireReadTenant(actor, query.companyId);
    return this.prisma.jobPosition.findMany({
      where: {
        ...(companyId ? { companyId } : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      },
      include: { department: { select: { id: true, nameFa: true } } },
      orderBy: [{ levelRank: 'desc' }, { titleFa: 'asc' }],
    });
  }

  async createPosition(dto: CreateJobPositionDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireWriteTenant(actor, dto.companyId);
    return this.prisma.$transaction(async (tx) => {
      const pos = await tx.jobPosition.create({
        data: {
          companyId,
          departmentId: dto.departmentId ?? null,
          code: dto.code.trim().toUpperCase(),
          titleFa: dto.titleFa.trim(),
          levelRank: dto.levelRank ?? 1,
        },
      });
      await tx.activityLog.create({
        data: {
          companyId,
          actorUserId: actor.userId,
          action: 'CREATE_JOB_POSITION',
          entityType: 'JobPosition',
          entityId: pos.id,
          summary: `سمت سازمانی ثبت شد: ${pos.titleFa}`,
        },
      });
      return pos;
    });
  }

  // ---- Employee Transfers & Direct Manager Assignment ----
  async transferEmployee(dto: TransferEmployeeDto, actor: AuthenticatedPrincipal) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: dto.userId } });
      if (!user) throw new NotFoundException('کارمند یافت نشد.');
      if (!isRecordInTenant(actor, user.companyId)) {
        throw new ForbiddenException('جابه‌جایی کارمند خارج از شرکت شما مجاز نیست.');
      }
      if (dto.toCompanyId && actor.role !== 'super_admin' && dto.toCompanyId !== actor.companyId) {
        throw new ForbiddenException('انتقال کارمند به شرکت دیگر فقط توسط مدیر ارشد مجاز است.');
      }
      if (dto.toManagerId && dto.toManagerId === dto.userId) {
        throw new BadRequestException('یک کارمند نمی‌تواند مدیر مستقیم خودش باشد.');
      }

      const targetCompanyId = dto.toCompanyId ?? user.companyId;
      if (dto.toManagerId) {
        const manager = await tx.user.findUnique({ where: { id: dto.toManagerId } });
        if (!manager || !manager.isActive) {
          throw new BadRequestException('مدیر مستقیم انتخاب‌شده فعال نیست.');
        }
        if (targetCompanyId && manager.companyId && manager.companyId !== targetCompanyId) {
          throw new BadRequestException('مدیر مستقیم باید عضو همان شرکت باشد.');
        }
      }

      const updatedUser = await tx.user.update({
        where: { id: dto.userId },
        data: {
          companyId: targetCompanyId,
          branchId: dto.toBranchId !== undefined ? dto.toBranchId : user.branchId,
          unitId: dto.toUnitId !== undefined ? dto.toUnitId : user.unitId,
          department: dto.toDepartment ?? user.department,
          positionId: dto.toPositionId !== undefined ? dto.toPositionId : user.positionId,
          managerUserId: dto.toManagerId !== undefined ? dto.toManagerId : user.managerUserId,
        },
        select: {
          id: true,
          displayName: true,
          employeeCode: true,
          companyId: true,
          branchId: true,
          unitId: true,
          department: true,
          positionId: true,
          managerUserId: true,
        },
      });

      const history = await tx.employeeTransferHistory.create({
        data: {
          companyId: targetCompanyId,
          userId: user.id,
          fromCompanyId: user.companyId,
          toCompanyId: targetCompanyId,
          fromBranchId: user.branchId,
          toBranchId: updatedUser.branchId,
          fromUnitId: user.unitId,
          toUnitId: updatedUser.unitId,
          fromDepartment: user.department,
          toDepartment: updatedUser.department,
          fromPositionId: user.positionId,
          toPositionId: updatedUser.positionId,
          fromManagerId: user.managerUserId,
          toManagerId: updatedUser.managerUserId,
          reason: dto.reason?.trim() ?? null,
          effectiveDate: dto.effectiveDate ? new Date(dto.effectiveDate) : new Date(),
          recordedByUserId: actor.userId,
        },
      });

      await tx.activityLog.create({
        data: {
          companyId: targetCompanyId,
          actorUserId: actor.userId,
          action: 'TRANSFER_EMPLOYEE',
          entityType: 'EmployeeTransferHistory',
          entityId: history.id,
          summary: `جابه‌جایی سازمانی ${user.displayName} ثبت شد`,
          afterSnapshot: history as unknown as Prisma.InputJsonValue,
        },
      });

      return { user: updatedUser, transfer: history };
    });
  }

  async listTransfers(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const companyId = this.requireReadTenant(actor, query.companyId);

    const where: Prisma.EmployeeTransferHistoryWhereInput = {
      ...(companyId ? { companyId } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.employeeTransferHistory.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { effectiveDate: 'desc' },
        include: {
          user: { select: { id: true, displayName: true, employeeCode: true } },
        },
      }),
      this.prisma.employeeTransferHistory.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async getFullTree(query: OrgQueryDto, actor: AuthenticatedPrincipal) {
    const companyId = this.requireReadTenant(actor, query.companyId);
    const whereCompany: Prisma.CompanyWhereInput = companyId ? { id: companyId } : { isActive: true };
    return this.prisma.company.findMany({
      where: whereCompany,
      include: {
        brands: { where: { isActive: true }, orderBy: { nameFa: 'asc' } },
        regions: {
          where: { isActive: true },
          include: {
            branches: {
              where: { isActive: true },
              include: { units: { where: { isActive: true } } },
            },
          },
        },
        departments: {
          where: { isActive: true },
          include: { positions: { where: { isActive: true } } },
        },
      },
      orderBy: { nameFa: 'asc' },
    });
  }
}

@ApiTags('Organization')
@ApiBearerAuth()
@Controller('org')
export class OrganizationController {
  constructor(private readonly orgService: OrganizationService) {}

  @Get('tree')
  @Roles('super_admin', 'org_admin', 'training_manager', 'approver')
  @ApiOperation({ summary: 'Get full multi-tenant organizational hierarchy tree' })
  getTree(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.getFullTree(query, actor);
  }

  @Get('companies')
  @Roles('super_admin', 'org_admin')
  listCompanies(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.listCompanies(query, actor);
  }

  @Post('companies')
  @Roles('super_admin')
  createCompany(@Body() dto: CreateCompanyDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.createCompany(dto, actor);
  }

  @Patch('companies/:id')
  @Roles('super_admin')
  updateCompany(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompanyDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.orgService.updateCompany(id, dto, actor);
  }

  @Get('brands')
  listBrands(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.listBrands(query, actor);
  }

  @Post('brands')
  @Roles('super_admin', 'org_admin', 'content_manager')
  createBrand(@Body() dto: CreateBrandDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.createBrand(dto, actor);
  }

  @Delete('brands/:id')
  @Roles('super_admin', 'org_admin')
  deleteBrand(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.deleteBrand(id, actor);
  }

  @Get('regions')
  listRegions(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.listRegions(query, actor);
  }

  @Post('regions')
  @Roles('super_admin', 'org_admin')
  createRegion(@Body() dto: CreateRegionDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.createRegion(dto, actor);
  }

  @Get('branches')
  listBranches(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.listBranches(query, actor);
  }

  @Post('branches')
  @Roles('super_admin', 'org_admin')
  createBranch(@Body() dto: CreateBranchDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.createBranch(dto, actor);
  }

  @Get('departments')
  listDepartments(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.listDepartments(query, actor);
  }

  @Post('departments')
  @Roles('super_admin', 'org_admin')
  createDepartment(@Body() dto: CreateDepartmentDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.createDepartment(dto, actor);
  }

  @Get('units')
  listUnits(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.listUnits(query, actor);
  }

  @Post('units')
  @Roles('super_admin', 'org_admin')
  createUnit(@Body() dto: CreateOrgUnitDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.createUnit(dto, actor);
  }

  @Get('positions')
  listPositions(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.listPositions(query, actor);
  }

  @Post('positions')
  @Roles('super_admin', 'org_admin')
  createPosition(@Body() dto: CreateJobPositionDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.createPosition(dto, actor);
  }

  @Post('transfers')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Transfer employee / update direct manager atomically with history log' })
  transferEmployee(@Body() dto: TransferEmployeeDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.transferEmployee(dto, actor);
  }

  @Get('transfers')
  @Roles('super_admin', 'org_admin', 'training_manager')
  listTransfers(@Query() query: OrgQueryDto, @CurrentUser() actor: AuthenticatedPrincipal) {
    return this.orgService.listTransfers(query, actor);
  }
}

@Module({
  controllers: [OrganizationController],
  providers: [OrganizationService],
  exports: [OrganizationService],
})
export class OrganizationModule {}
