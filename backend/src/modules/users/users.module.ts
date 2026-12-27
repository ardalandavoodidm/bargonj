import {
  BadRequestException,
  Body,
  ConflictException,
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
import { EmploymentStatus, Prisma, RegistrationRequestStatus, UserRole } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { dispatchEmailWebhook } from '../../common/mail/email-delivery.utils';
import {
  generateSecureToken,
  hashPassword,
  sha256Hex,
  validatePasswordStrength,
} from '../../common/crypto/security.utils';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../../common/decorators/auth.decorators';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  AppRole,
  canAssignTargetRole,
  isWithinOrgScope,
} from '../../common/rbac/rbac.constants';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';
import { QueueProducerService } from '../../infrastructure/queue/queue.module';
import { AuthModule } from '../auth/auth.module';
import { AuthService } from '../auth/auth.service';

class UsersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsEnum(EmploymentStatus)
  employmentStatus?: EmploymentStatus;

  @IsOptional()
  @IsString()
  department?: string;
}

class UpdateUserRoleDto {
  @IsEnum(UserRole)
  role!: UserRole;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

class UpdateEmploymentStatusDto {
  @IsEnum(EmploymentStatus)
  employmentStatus!: EmploymentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

class UpdateUserProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  jobTitle?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  unitId?: string;

  @IsOptional()
  @IsUUID()
  positionId?: string;

  @IsOptional()
  @IsUUID()
  managerUserId?: string;
}

class ReviewRegistrationRequestDto {
  @IsIn(['approve', 'reject'])
  action!: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}

class UpdateRegistrationSettingsDto {
  @IsBoolean()
  allowDirectRegistration!: boolean;
}

class CreateEmployeeInviteDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  employeeCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  displayName!: string;

  @IsEnum(UserRole)
  role!: UserRole;

  @IsOptional()
  @IsString()
  companyId?: string;

  @IsOptional()
  @IsString()
  branchId?: string;

  @IsOptional()
  @IsString()
  unitId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;
}

class BulkImportEmployeeItemDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  employeeCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  displayName!: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  temporaryPassword?: string;
}

class BulkImportEmployeesDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BulkImportEmployeeItemDto)
  employees!: BulkImportEmployeeItemDto[];
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueProducerService,
    private readonly authService: AuthService,
  ) {}

  private async logUserAudit(
    actorUserId: string,
    action: string,
    entityId: string,
    summary: string,
  ): Promise<void> {
    await this.queue
      .enqueueAuditLog({
        actorUserId,
        action,
        entityType: 'User',
        entityId,
        summary,
      })
      .catch(async () => {
        await this.prisma.activityLog
          .create({
            data: { actorUserId, action, entityType: 'User', entityId, summary },
          })
          .catch(() => undefined);
      });
  }

  private async assertNotLastSuperAdmin(targetUserId: string): Promise<void> {
    const activeSuperAdmins = await this.prisma.user.count({
      where: {
        role: UserRole.super_admin,
        isActive: true,
        employmentStatus: EmploymentStatus.active,
        id: { not: targetUserId },
      },
    });
    if (activeSuperAdmins === 0) {
      throw new ConflictException('حذف، غیرفعال‌سازی یا تغییر نقش آخرین مدیر ارشد مجاز نیست.');
    }
  }

  async getMe(userId: string) {
    return this.authService.getMe(userId);
  }

  async listUsers(query: UsersQueryDto, actor: AuthenticatedPrincipal) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    // Enforce server-side organizational scope isolation for non-super-admins.
    const scopeFilter: Prisma.UserWhereInput =
      actor.role === 'super_admin'
        ? {}
        : {
            ...(actor.companyId ? { companyId: actor.companyId } : {}),
            ...(actor.branchId ? { branchId: actor.branchId } : {}),
            ...(actor.unitId ? { unitId: actor.unitId } : {}),
            ...(actor.department && actor.department !== 'general'
              ? { department: actor.department }
              : {}),
          };

    const where: Prisma.UserWhereInput = {
      ...scopeFilter,
      ...(query.role ? { role: query.role } : {}),
      ...(query.employmentStatus ? { employmentStatus: query.employmentStatus } : {}),
      ...(query.department ? { department: query.department } : {}),
      ...(query.search
        ? {
            OR: [
              { displayName: { contains: query.search, mode: 'insensitive' } },
              { employeeCode: { contains: query.search, mode: 'insensitive' } },
              { department: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          employeeCode: true,
          displayName: true,
          companyId: true,
          branchId: true,
          unitId: true,
          department: true,
          jobTitle: true,
          role: true,
          employmentStatus: true,
          isActive: true,
          deactivatedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items, pagination: buildPaginationMeta(page, pageSize, total) };
  }

  async getUserById(targetUserId: string, actor: AuthenticatedPrincipal) {
    // Allow users to read only themselves unless they hold users:read within org scope.
    const isSelf = actor.userId === targetUserId;
    if (!isSelf && actor.role === 'employee') {
      throw new ForbiddenException('دسترسی به اطلاعات سایر کاربران مجاز نیست.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        employeeCode: true,
        displayName: true,
        companyId: true,
        branchId: true,
        unitId: true,
        department: true,
        jobTitle: true,
        role: true,
        employmentStatus: true,
        isActive: true,
        createdAt: true,
        ...(isSelf || actor.role === 'super_admin' || actor.role === 'org_admin'
          ? { privateInfo: { select: { email: true, phone: true, totpEnabled: true, lastLoginAt: true } } }
          : {}),
      },
    });
    if (!user) throw new NotFoundException('کاربر درخواستی یافت نشد.');

    if (!isSelf && !isWithinOrgScope(actor.role, actor, user)) {
      throw new ForbiddenException('این کاربر خارج از محدوده سازمانی شما قرار دارد.');
    }
    return user;
  }

  async updateRole(
    targetUserId: string,
    dto: UpdateUserRoleDto,
    actor: AuthenticatedPrincipal,
  ) {
    const nextRole = dto.role as AppRole;
    if (!canAssignTargetRole(actor.role, nextRole)) {
      throw new ForbiddenException('شما مجوز تخصیص این نقش را ندارید.');
    }

    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new NotFoundException('کاربر درخواستی یافت نشد.');

    if (!isWithinOrgScope(actor.role, actor, target)) {
      throw new ForbiddenException('کاربر انتخاب‌شده خارج از محدوده سازمانی شما است.');
    }
    if (target.role === UserRole.super_admin && actor.role !== 'super_admin') {
      throw new ForbiddenException('تغییر نقش مدیر ارشد فقط توسط مدیر ارشد مجاز است.');
    }
    if (target.role === UserRole.super_admin && nextRole !== UserRole.super_admin) {
      await this.assertNotLastSuperAdmin(targetUserId);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: targetUserId },
        data: { role: dto.role },
        select: { id: true, employeeCode: true, displayName: true, role: true },
      });

      if (dto.role === UserRole.super_admin) {
        await tx.adminRegistry.upsert({
          where: { userId: targetUserId },
          update: { grantedByUserId: actor.userId, revokedAt: null },
          create: { userId: targetUserId, grantedByUserId: actor.userId },
        });
      } else {
        await tx.adminRegistry.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return user;
    });

    await this.authService.logoutAllSessions(targetUserId, actor.userId, 'ROLE_CHANGED');
    await this.logUserAudit(
      actor.userId,
      'UPDATE_USER_ROLE',
      targetUserId,
      `Role changed from ${target.role} to ${dto.role}${dto.reason ? ` (${dto.reason})` : ''}`,
    );
    return updated;
  }

  async updateEmploymentStatus(
    targetUserId: string,
    dto: UpdateEmploymentStatusDto,
    actor: AuthenticatedPrincipal,
  ) {
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new NotFoundException('کاربر درخواستی یافت نشد.');

    if (!isWithinOrgScope(actor.role, actor, target)) {
      throw new ForbiddenException('کاربر خارج از محدوده سازمانی شما است.');
    }
    const isDeactivating =
      dto.employmentStatus === EmploymentStatus.suspended ||
      dto.employmentStatus === EmploymentStatus.terminated;

    if (target.role === UserRole.super_admin && isDeactivating) {
      await this.assertNotLastSuperAdmin(targetUserId);
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        employmentStatus: dto.employmentStatus,
        isActive: !isDeactivating,
        deactivatedAt: isDeactivating ? new Date() : null,
        deactivatedByUserId: isDeactivating ? actor.userId : null,
      },
      select: {
        id: true,
        employeeCode: true,
        displayName: true,
        employmentStatus: true,
        isActive: true,
      },
    });

    if (isDeactivating) {
      await this.authService.logoutAllSessions(
        targetUserId,
        actor.userId,
        `STATUS_${dto.employmentStatus.toUpperCase()}`,
      );
    }

    await this.logUserAudit(
      actor.userId,
      'UPDATE_EMPLOYMENT_STATUS',
      targetUserId,
      `Status changed to ${dto.employmentStatus}${dto.reason ? ` (${dto.reason})` : ''}`,
    );
    return updated;
  }

  async createInvite(dto: CreateEmployeeInviteDto, actor: AuthenticatedPrincipal) {
    if (!canAssignTargetRole(actor.role, dto.role as AppRole)) {
      throw new ForbiddenException('مجوز دعوت با این نقش سازمانی را ندارید.');
    }

    const targetScope = {
      companyId: dto.companyId ?? actor.companyId ?? null,
      branchId: dto.branchId ?? actor.branchId ?? null,
      unitId: dto.unitId ?? actor.unitId ?? null,
      department: dto.department ?? actor.department ?? 'general',
    };
    if (!isWithinOrgScope(actor.role, actor, targetScope)) {
      throw new ForbiddenException('دعوت کاربر خارج از محدوده سازمانی شما مجاز نیست.');
    }

    const duplicate = await this.prisma.user.findUnique({
      where: { employeeCode: dto.employeeCode.trim() },
    });
    if (duplicate) {
      throw new ConflictException('کد پرسنلی واردشده قبلاً ثبت شده است.');
    }

    const rawToken = generateSecureToken(32);
    const invite = await this.prisma.employeeInvite.create({
      data: {
        email: dto.email.trim().toLowerCase(),
        employeeCode: dto.employeeCode.trim(),
        displayName: dto.displayName.trim(),
        role: dto.role,
        companyId: targetScope.companyId,
        branchId: targetScope.branchId,
        unitId: targetScope.unitId,
        department: targetScope.department,
        tokenHash: sha256Hex(rawToken),
        invitedByUserId: actor.userId,
        expiresAt: new Date(Date.now() + 7 * 86_400_000),
      },
      select: {
        id: true,
        email: true,
        employeeCode: true,
        role: true,
        expiresAt: true,
      },
    });

    await this.logUserAudit(
      actor.userId,
      'CREATE_EMPLOYEE_INVITE',
      invite.id,
      `Invited employee ${invite.employeeCode} (${invite.role})`,
    );

    return { invite, inviteToken: rawToken };
  }

  async bulkImport(dto: BulkImportEmployeesDto, actor: AuthenticatedPrincipal) {
    if (!dto.employees.length) {
      throw new BadRequestException('فهرست کارکنان خالی است.');
    }

    const results = { created: 0, skipped: 0, failed: 0, errors: [] as string[] };

    for (const item of dto.employees) {
      const targetRole = (item.role ?? UserRole.employee) as AppRole;
      if (!canAssignTargetRole(actor.role, targetRole)) {
        results.failed += 1;
        results.errors.push(`${item.employeeCode}: مجوز تخصیص نقش ${targetRole} وجود ندارد.`);
        continue;
      }
      try {
        const exists = await this.prisma.user.findUnique({
          where: { employeeCode: item.employeeCode.trim() },
        });
        if (exists) {
          results.skipped += 1;
          continue;
        }
        if (item.temporaryPassword) {
          const check = validatePasswordStrength(item.temporaryPassword);
          if (!check.ok) {
            results.failed += 1;
            results.errors.push(`${item.employeeCode}: ${check.reason}`);
            continue;
          }
        }
        await this.prisma.user.create({
          data: {
            employeeCode: item.employeeCode.trim(),
            displayName: item.displayName.trim(),
            role: item.role ?? UserRole.employee,
            companyId: actor.companyId ?? null,
            branchId: actor.branchId ?? null,
            unitId: actor.unitId ?? null,
            department: item.department ?? actor.department ?? 'general',
            employmentStatus: EmploymentStatus.active,
            isActive: true,
            mustChangePassword: true,
            privateInfo: {
              create: {
                email: item.email.trim().toLowerCase(),
                passwordHash: item.temporaryPassword ? hashPassword(item.temporaryPassword) : null,
                passwordUpdatedAt: item.temporaryPassword ? new Date() : null,
              },
            },
          },
        });
        results.created += 1;
      } catch (err) {
        results.failed += 1;
        results.errors.push(
          `${item.employeeCode}: ${err instanceof Error ? err.message : 'خطای ثبت'}`,
        );
      }
    }

    await this.logUserAudit(
      actor.userId,
      'BULK_IMPORT_EMPLOYEES',
      actor.userId,
      `Bulk import completed: created=${results.created}, skipped=${results.skipped}, failed=${results.failed}`,
    );
    return results;
  }

  async updateUserProfile(id: string, dto: UpdateUserProfileDto, actor: AuthenticatedPrincipal) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('کاربر یافت نشد.');
    if (actor.role !== 'super_admin' && target.companyId && target.companyId !== actor.companyId) {
      throw new ForbiddenException('دسترسی به کاربر شرکت دیگر مجاز نیست.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(dto.displayName !== undefined ? { displayName: dto.displayName.trim() } : {}),
          ...(dto.department !== undefined ? { department: dto.department.trim() || 'general' } : {}),
          ...(dto.jobTitle !== undefined ? { jobTitle: dto.jobTitle.trim() || null } : {}),
          ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}),
          ...(dto.unitId !== undefined ? { unitId: dto.unitId } : {}),
          ...(dto.positionId !== undefined ? { positionId: dto.positionId } : {}),
          ...(dto.managerUserId !== undefined ? { managerUserId: dto.managerUserId } : {}),
        },
        select: {
          id: true,
          employeeCode: true,
          displayName: true,
          department: true,
          jobTitle: true,
          branchId: true,
          unitId: true,
          positionId: true,
          managerUserId: true,
          role: true,
          employmentStatus: true,
          isActive: true,
        },
      });
      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'UPDATE_USER_PROFILE',
          entityType: 'User',
          entityId: id,
          summary: `مشخصات سازمانی «${user.displayName}» به‌روزرسانی شد`,
        },
      });
      return user;
    });
    return updated;
  }

  async listInvites(actor: AuthenticatedPrincipal) {
    const where: Prisma.EmployeeInviteWhereInput =
      actor.role === 'super_admin' ? {} : { companyId: actor.companyId ?? undefined };
    const now = new Date();
    const invites = await this.prisma.employeeInvite.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        email: true,
        employeeCode: true,
        displayName: true,
        role: true,
        department: true,
        companyId: true,
        expiresAt: true,
        acceptedAt: true,
        createdAt: true,
      },
    });
    return invites.map((inv) => ({
      ...inv,
      status: inv.acceptedAt
        ? 'accepted'
        : inv.expiresAt <= now
          ? 'expired'
          : 'pending',
    }));
  }

  async revokeInvite(id: string, actor: AuthenticatedPrincipal) {
    const existing = await this.prisma.employeeInvite.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('دعوت‌نامه یافت نشد.');
    if (actor.role !== 'super_admin' && existing.companyId && existing.companyId !== actor.companyId) {
      throw new ForbiddenException('دسترسی به دعوت‌نامه شرکت دیگر مجاز نیست.');
    }
    if (existing.acceptedAt) {
      throw new BadRequestException('دعوت‌نامه پذیرفته‌شده قابل لغو نیست.');
    }
    await this.prisma.$transaction([
      this.prisma.employeeInvite.delete({ where: { id } }),
      this.prisma.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'REVOKE_EMPLOYEE_INVITE',
          entityType: 'EmployeeInvite',
          entityId: id,
          summary: `دعوت‌نامه ${existing.employeeCode} (${existing.email}) لغو شد`,
        },
      }),
    ]);
    return { revoked: true };
  }

  async listRegistrationRequests(
    status: RegistrationRequestStatus | undefined,
    actor: AuthenticatedPrincipal,
  ) {
    const where: Prisma.RegistrationRequestWhereInput = {
      ...(actor.role === 'super_admin' ? {} : { companyId: actor.companyId ?? undefined }),
      ...(status ? { status } : {}),
    };
    return this.prisma.registrationRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async reviewRegistrationRequest(
    id: string,
    dto: ReviewRegistrationRequestDto,
    actor: AuthenticatedPrincipal,
  ) {
    const reqRecord = await this.prisma.registrationRequest.findUnique({ where: { id } });
    if (!reqRecord) throw new NotFoundException('درخواست عضویت یافت نشد.');
    if (actor.role !== 'super_admin' && reqRecord.companyId && reqRecord.companyId !== actor.companyId) {
      throw new ForbiddenException('دسترسی به درخواست شرکت دیگر مجاز نیست.');
    }
    if (reqRecord.status !== 'pending_review') {
      throw new BadRequestException('این درخواست قبلاً بررسی شده است.');
    }

    const emailCfg = {
      webhookUrl: process.env.INTERNAL_EMAIL_WEBHOOK_URL,
      apiKey: process.env.INTERNAL_EMAIL_API_KEY,
      nodeEnv: process.env.NODE_ENV,
    };

    if (dto.action === 'reject') {
      const updated = await this.prisma.$transaction(async (tx) => {
        const res = await tx.registrationRequest.update({
          where: { id },
          data: {
            status: 'rejected',
            rejectionReason: dto.reason?.trim() || 'عدم تأیید توسط مدیر سازمان',
            reviewedByUserId: actor.userId,
            reviewedAt: new Date(),
          },
        });
        await tx.activityLog.create({
          data: {
            actorUserId: actor.userId,
            action: 'REJECT_REGISTRATION_REQUEST',
            entityType: 'RegistrationRequest',
            entityId: id,
            summary: `درخواست عضویت ${reqRecord.employeeCode} رد شد`,
          },
        });
        return res;
      });
      await dispatchEmailWebhook(
        {
          to: reqRecord.email,
          subject: 'نتیجه درخواست عضویت در بارگُنج',
          text: `درخواست عضویت شما برای کد پرسنلی ${reqRecord.employeeCode} تأیید نشد.\nدلیل: ${updated.rejectionReason}`,
          template: 'registration_rejected',
        },
        emailCfg,
      );
      return { request: updated };
    }

    const targetRole = dto.role ?? UserRole.employee;
    if (!canAssignTargetRole(actor.role as AppRole, targetRole as AppRole)) {
      throw new ForbiddenException('مجوز تخصیص این نقش را ندارید.');
    }

    const rawInviteToken = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + 7 * 86_400_000);

    const result = await this.prisma.$transaction(async (tx) => {
      const invite = await tx.employeeInvite.create({
        data: {
          email: reqRecord.email,
          employeeCode: reqRecord.employeeCode,
          displayName: reqRecord.displayName,
          role: targetRole,
          companyId: reqRecord.companyId ?? actor.companyId ?? null,
          branchId: reqRecord.branchId,
          unitId: reqRecord.unitId,
          department: reqRecord.department,
          tokenHash: sha256Hex(rawInviteToken),
          invitedByUserId: actor.userId,
          expiresAt,
        },
      });
      const updatedReq = await tx.registrationRequest.update({
        where: { id },
        data: {
          status: 'approved',
          reviewedByUserId: actor.userId,
          reviewedAt: new Date(),
          inviteId: invite.id,
        },
      });
      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'APPROVE_REGISTRATION_REQUEST',
          entityType: 'RegistrationRequest',
          entityId: id,
          summary: `درخواست عضویت ${reqRecord.employeeCode} تأیید و دعوت‌نامه فعال‌سازی صادر شد`,
        },
      });
      return { request: updatedReq, invite };
    });

    const emailRes = await dispatchEmailWebhook(
      {
        to: reqRecord.email,
        subject: 'تأیید عضویت و فعال‌سازی حساب بارگُنج',
        text: `درخواست عضویت شما تأیید شد. برای فعال‌سازی حساب کاربری و تعیین رمز عبور از توکن زیر استفاده کنید:\n${rawInviteToken}`,
        template: 'registration_approved',
      },
      emailCfg,
    );

    return {
      request: result.request,
      inviteId: result.invite.id,
      expiresAt: result.invite.expiresAt,
      emailDelivered: emailRes.delivered,
      ...(emailRes.delivered ? {} : { inviteToken: rawInviteToken }),
    };
  }

  async getRegistrationSettings() {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { scopeKey: 'global:allow_direct_registration' },
    });
    const value = setting?.value as { allowDirectRegistration?: boolean } | boolean | undefined;
    const allowDirectRegistration =
      typeof value === 'boolean'
        ? value
        : Boolean(value && typeof value === 'object' && value.allowDirectRegistration);
    return { allowDirectRegistration };
  }

  async updateRegistrationSettings(
    dto: UpdateRegistrationSettingsDto,
    actor: AuthenticatedPrincipal,
  ) {
    const value = { allowDirectRegistration: dto.allowDirectRegistration };
    await this.prisma.$transaction(async (tx) => {
      await tx.systemSetting.upsert({
        where: { scopeKey: 'global:allow_direct_registration' },
        update: {
          value,
          updatedByUserId: actor.userId,
        },
        create: {
          scopeKey: 'global:allow_direct_registration',
          key: 'allow_direct_registration',
          value,
          description: 'Allow direct organizational registration requests pending admin review',
          updatedByUserId: actor.userId,
        },
      });
      await tx.activityLog.create({
        data: {
          actorUserId: actor.userId,
          action: 'UPDATE_REGISTRATION_POLICY',
          entityType: 'SystemSetting',
          entityId: 'global:allow_direct_registration',
          summary: `ثبت درخواست عضویت مستقیم ${dto.allowDirectRegistration ? 'فعال' : 'غیرفعال'} شد`,
        },
      });
    });
    return value;
  }
}

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile and org scope' })
  getMe(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.usersService.getMe(user.userId);
  }

  @Get()
  @RequirePermissions('users:read')
  @ApiOperation({ summary: 'List organizational employees scoped to actor company/branch/unit/department' })
  listUsers(
    @Query() query: UsersQueryDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.listUsers(query, actor);
  }

  @Get('registration-requests')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'List organizational membership registration requests' })
  listRegistrationRequests(
    @Query('status') status: RegistrationRequestStatus | undefined,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.listRegistrationRequests(status, actor);
  }

  @Post('registration-requests/:id/review')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Approve or reject a registration request and audit decision' })
  reviewRegistrationRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewRegistrationRequestDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.reviewRegistrationRequest(id, dto, actor);
  }

  @Get('settings/registration')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Read direct registration policy toggle' })
  getRegistrationSettings() {
    return this.usersService.getRegistrationSettings();
  }

  @Patch('settings/registration')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Enable or disable direct organizational registration requests' })
  updateRegistrationSettings(
    @Body() dto: UpdateRegistrationSettingsDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.updateRegistrationSettings(dto, actor);
  }

  @Get('invites')
  @RequirePermissions('users:invite')
  @ApiOperation({ summary: 'List active, expired, and accepted employee invites' })
  listInvites(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.usersService.listInvites(actor);
  }

  @Delete('invites/:id')
  @RequirePermissions('users:invite')
  @ApiOperation({ summary: 'Revoke a pending employee invite' })
  revokeInvite(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.revokeInvite(id, actor);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get single user profile with IDOR and org scope protection' })
  getUserById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.getUserById(id, actor);
  }

  @Patch(':id')
  @Roles('super_admin', 'org_admin')
  @ApiOperation({ summary: 'Edit organizational employee profile fields' })
  updateUserProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserProfileDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.updateUserProfile(id, dto, actor);
  }

  @Patch(':id/role')
  @RequirePermissions('users:assign_role')
  @ApiOperation({ summary: 'Update user role with escalation and last-super-admin guards' })
  updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.updateRole(id, dto, actor);
  }

  @Patch(':id/status')
  @RequirePermissions('users:deactivate')
  @ApiOperation({ summary: 'Update employment status / deactivate account and revoke active sessions' })
  updateEmploymentStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmploymentStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.updateEmploymentStatus(id, dto, actor);
  }

  @Post('invites')
  @RequirePermissions('users:invite')
  @ApiOperation({ summary: 'Issue an organization-only employee invite token' })
  createInvite(
    @Body() dto: CreateEmployeeInviteDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.createInvite(dto, actor);
  }

  @Post('bulk-import')
  @Roles('super_admin', 'org_admin')
  @RequirePermissions('users:bulk_import')
  @ApiOperation({ summary: 'Bulk import organizational employees (max 200 per batch)' })
  bulkImport(
    @Body() dto: BulkImportEmployeesDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.usersService.bulkImport(dto, actor);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
