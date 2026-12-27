import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmploymentStatus, UserRole } from '@prisma/client';
import { timingSafeEqual } from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import {
  buildOtpAuthUri,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateSecureToken,
  generateTotpSecret,
  hashPassword,
  sha256Hex,
  signHs256Jwt,
  validatePasswordStrength,
  verifyPassword,
  verifyTotpCode,
} from '../../common/crypto/security.utils';
import type { AuthenticatedPrincipal } from '../../common/decorators/auth.decorators';
import type { ValidatedEnv } from '../../common/env/env.schema';
import { dispatchEmailWebhook } from '../../common/mail/email-delivery.utils';
import {
  AppRole,
  isAdminRoleRequiring2Fa,
  ROLE_PERMISSIONS,
} from '../../common/rbac/rbac.constants';
import { PrismaService } from '../../infrastructure/prisma/prisma.module';
import { QueueProducerService } from '../../infrastructure/queue/queue.module';
import { RedisService } from '../../infrastructure/redis/redis.module';
import type {
  AcceptInviteDto,
  BootstrapSuperAdminDto,
  ChangePasswordDto,
  DisableTotpDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterRequestDto,
  ResetPasswordDto,
} from './auth.dto';

export interface SsoProviderMetadata {
  id: string;
  labelFa: string;
  protocol: 'oidc' | 'saml';
  enabled: boolean;
}

export interface RequestClientMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queue: QueueProducerService,
    private readonly config: ConfigService<ValidatedEnv, true>,
  ) {}

  private buildAccessToken(params: {
    userId: string;
    sessionId: string;
    email?: string | null;
    employeeCode?: string | null;
    displayName: string;
    role: AppRole;
    companyId?: string | null;
    branchId?: string | null;
    unitId?: string | null;
    department?: string | null;
  }): { accessToken: string; expiresInSeconds: number } {
    const expiresInSeconds = this.config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true });
    const accessToken = signHs256Jwt(
      {
        sub: params.userId,
        sid: params.sessionId,
        email: params.email ?? undefined,
        employeeCode: params.employeeCode ?? undefined,
        displayName: params.displayName,
        role: params.role,
        companyId: params.companyId ?? undefined,
        branchId: params.branchId ?? undefined,
        unitId: params.unitId ?? undefined,
        department: params.department ?? undefined,
      },
      this.config.get('JWT_SECRET', { infer: true }),
      {
        issuer: this.config.get('JWT_ISSUER', { infer: true }),
        audience: this.config.get('JWT_AUDIENCE', { infer: true }),
        expiresInSeconds,
      },
    );
    return { accessToken, expiresInSeconds };
  }

  private async createSession(
    userId: string,
    meta: RequestClientMeta,
    familyId = uuidv4(),
  ): Promise<{ sessionId: string; refreshToken: string; expiresAt: Date }> {
    const refreshToken = generateSecureToken(48);
    const refreshDays = this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    const expiresAt = new Date(Date.now() + refreshDays * 86_400_000);

    const session = await this.prisma.userSession.create({
      data: {
        userId,
        familyId,
        refreshTokenHash: sha256Hex(refreshToken),
        userAgent: meta.userAgent?.slice(0, 290) ?? null,
        ipAddress: meta.ipAddress?.slice(0, 60) ?? null,
        expiresAt,
      },
    });
    return { sessionId: session.id, refreshToken, expiresAt };
  }

  private async revokeSessionInCache(sessionId: string): Promise<void> {
    const ttl = this.config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true }) + 60;
    await this.redis.setJson(`revoked_session:${sessionId}`, true, ttl);
  }

  private async logAuthEvent(
    actorUserId: string | null,
    action: string,
    entityId: string,
    summary: string,
  ): Promise<void> {
    await this.queue
      .enqueueAuditLog({
        actorUserId: actorUserId ?? 'system',
        action,
        entityType: 'Auth',
        entityId,
        summary,
      })
      .catch(async () => {
        // Ensure auth/role audit logs persist even if Redis queue is briefly unavailable.
        await this.prisma.activityLog
          .create({
            data: {
              actorUserId,
              action,
              entityType: 'Auth',
              entityId,
              summary,
            },
          })
          .catch(() => undefined);
      });
  }

  async login(dto: LoginDto, meta: RequestClientMeta) {
    const identifier = dto.identifier.trim();
    const isEmail = identifier.includes('@');

    const user = await this.prisma.user.findFirst({
      where: isEmail
        ? { privateInfo: { email: identifier.toLowerCase() } }
        : { employeeCode: identifier },
      include: { privateInfo: true },
    });

    if (!user || !user.privateInfo) {
      throw new UnauthorizedException('اطلاعات ورود نامعتبر است.');
    }

    if (!user.isActive || user.employmentStatus !== EmploymentStatus.active) {
      throw new ForbiddenException('حساب کاربری غیرفعال یا تعلیق شده است.');
    }

    const now = new Date();
    if (user.privateInfo.lockedUntil && user.privateInfo.lockedUntil > now) {
      const remainingMins = Math.ceil((user.privateInfo.lockedUntil.getTime() - now.getTime()) / 60_000);
      throw new ForbiddenException(
        `حساب به دلیل تلاش‌های ناموفق موقتاً قفل شده است. حدود ${remainingMins} دقیقه دیگر تلاش کنید.`,
      );
    }

    const passwordValid = verifyPassword(dto.password, user.privateInfo.passwordHash);
    if (!passwordValid) {
      const maxAttempts = this.config.get('MAX_FAILED_LOGIN_ATTEMPTS', { infer: true });
      const lockMinutes = this.config.get('LOGIN_LOCKOUT_MINUTES', { infer: true });
      const nextAttempts = user.privateInfo.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= maxAttempts;

      await this.prisma.userPrivateInfo.update({
        where: { userId: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + lockMinutes * 60_000) : null,
        },
      });
      await this.logAuthEvent(
        user.id,
        shouldLock ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        user.id,
        shouldLock
          ? `Account locked after ${nextAttempts} failed attempts from ${meta.ipAddress ?? 'unknown'}`
          : `Failed login attempt (${nextAttempts}/${maxAttempts})`,
      );
      throw new UnauthorizedException('اطلاعات ورود نامعتبر است.');
    }

    const role = user.role as AppRole;
    const requireAdmin2Fa = this.config.get('REQUIRE_ADMIN_2FA', { infer: true });

    if (user.privateInfo.totpEnabled && user.privateInfo.totpSecretEncrypted) {
      if (!dto.totpCode || !dto.totpCode.trim()) {
        return {
          requiresTwoFactor: true,
          twoFactorSetupRequired: false,
          message: 'کد تأیید دومرحله‌ای را وارد کنید.',
        };
      }
      const encKey = this.config.get('AUTH_ENCRYPTION_KEY', { infer: true });
      const secret = decryptSecret(user.privateInfo.totpSecretEncrypted, encKey);
      const validTotp = verifyTotpCode(secret, dto.totpCode);

      let recoveryIndex = -1;
      if (!validTotp) {
        const hashedCandidate = sha256Hex(dto.totpCode.trim().toUpperCase());
        recoveryIndex = user.privateInfo.totpRecoveryCodesHash.indexOf(hashedCandidate);
      }

      if (!validTotp && recoveryIndex === -1) {
        await this.logAuthEvent(user.id, 'LOGIN_2FA_FAILED', user.id, 'Invalid TOTP/recovery code');
        throw new UnauthorizedException('کد تأیید دومرحله‌ای نامعتبر است.');
      }

      if (recoveryIndex >= 0) {
        const remainingCodes = [...user.privateInfo.totpRecoveryCodesHash];
        remainingCodes.splice(recoveryIndex, 1);
        await this.prisma.userPrivateInfo.update({
          where: { userId: user.id },
          data: { totpRecoveryCodesHash: remainingCodes },
        });
      }
    }

    await this.prisma.userPrivateInfo.update({
      where: { userId: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        lastLoginIp: meta.ipAddress?.slice(0, 60) ?? null,
      },
    });

    const session = await this.createSession(user.id, meta);
    const { accessToken, expiresInSeconds } = this.buildAccessToken({
      userId: user.id,
      sessionId: session.sessionId,
      email: user.privateInfo.email,
      employeeCode: user.employeeCode,
      displayName: user.displayName,
      role,
      companyId: user.companyId,
      branchId: user.branchId,
      unitId: user.unitId,
      department: user.department,
    });

    await this.logAuthEvent(
      user.id,
      'LOGIN_SUCCESS',
      session.sessionId,
      `User signed in with role ${role}`,
    );

    return {
      requiresTwoFactor: false,
      twoFactorSetupRequired:
        requireAdmin2Fa && isAdminRoleRequiring2Fa(role) && !user.privateInfo.totpEnabled,
      mustChangePassword: user.mustChangePassword,
      accessToken,
      refreshToken: session.refreshToken,
      expiresInSeconds,
      user: {
        id: user.id,
        employeeCode: user.employeeCode,
        email: user.privateInfo.email,
        displayName: user.displayName,
        role,
        permissions: ROLE_PERMISSIONS[role],
        companyId: user.companyId,
        branchId: user.branchId,
        unitId: user.unitId,
        department: user.department,
        jobTitle: user.jobTitle,
        avatarUrl: user.avatarUrl,
        employmentStatus: user.employmentStatus,
        totpEnabled: user.privateInfo.totpEnabled,
      },
    };
  }

  async refresh(rawRefreshToken: string | undefined, meta: RequestClientMeta) {
    if (!rawRefreshToken || rawRefreshToken.trim().length < 20) {
      throw new UnauthorizedException('توکن تمدید نشست ارسال نشده است.');
    }

    const tokenHash = sha256Hex(rawRefreshToken.trim());
    const existing = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: { include: { privateInfo: true } } },
    });

    if (!existing) {
      throw new UnauthorizedException('نشست کاربری معتبر نیست.');
    }

    // Reuse detection: if a revoked token is presented again, invalidate the entire family.
    if (existing.revokedAt) {
      const familySessions = await this.prisma.userSession.findMany({
        where: { familyId: existing.familyId, revokedAt: null },
        select: { id: true },
      });
      await this.prisma.userSession.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'REFRESH_TOKEN_REUSE_DETECTED' },
      });
      await Promise.all(familySessions.map((s) => this.revokeSessionInCache(s.id)));
      await this.logAuthEvent(
        existing.userId,
        'SESSION_REUSE_DETECTED',
        existing.familyId,
        'Revoked entire session family after reused refresh token',
      );
      throw new UnauthorizedException('نشست به دلیل ریسک امنیتی لغو شد. مجدداً وارد شوید.');
    }

    if (existing.expiresAt <= new Date()) {
      throw new UnauthorizedException('نشست کاربری منقضی شده است.');
    }

    if (!existing.user.isActive || existing.user.employmentStatus !== EmploymentStatus.active) {
      await this.revokeSessionInCache(existing.id);
      throw new ForbiddenException('حساب کاربری غیرفعال است.');
    }

    await this.prisma.userSession.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), revokeReason: 'ROTATED' },
    });
    await this.revokeSessionInCache(existing.id);

    const nextSession = await this.createSession(existing.userId, meta, existing.familyId);
    const role = existing.user.role as AppRole;
    const { accessToken, expiresInSeconds } = this.buildAccessToken({
      userId: existing.user.id,
      sessionId: nextSession.sessionId,
      email: existing.user.privateInfo?.email,
      employeeCode: existing.user.employeeCode,
      displayName: existing.user.displayName,
      role,
      companyId: existing.user.companyId,
      branchId: existing.user.branchId,
      unitId: existing.user.unitId,
      department: existing.user.department,
    });

    return {
      accessToken,
      refreshToken: nextSession.refreshToken,
      expiresInSeconds,
    };
  }

  async logout(actor: AuthenticatedPrincipal) {
    await this.prisma.userSession.updateMany({
      where: { id: actor.sessionId, userId: actor.userId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'USER_LOGOUT' },
    });
    await this.revokeSessionInCache(actor.sessionId);
    await this.logAuthEvent(actor.userId, 'LOGOUT', actor.sessionId, 'User logged out');
    return { loggedOut: true };
  }

  async logoutAllSessions(userId: string, actorId: string, reason = 'LOGOUT_ALL') {
    const active = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null },
      select: { id: true },
    });
    await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: reason },
    });
    await Promise.all(active.map((s) => this.revokeSessionInCache(s.id)));
    await this.logAuthEvent(actorId, 'LOGOUT_ALL_SESSIONS', userId, `Revoked ${active.length} active sessions`);
    return { revokedCount: active.length };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        employeeCode: true,
        displayName: true,
        role: true,
        employmentStatus: true,
        companyId: true,
        branchId: true,
        unitId: true,
        department: true,
        jobTitle: true,
        avatarUrl: true,
        isActive: true,
        mustChangePassword: true,
        onboardingCompletedAt: true,
        createdAt: true,
        privateInfo: {
          select: {
            email: true,
            phone: true,
            totpEnabled: true,
            lastLoginAt: true,
          },
        },
        company: { select: { id: true, code: true, nameFa: true } },
        branch: { select: { id: true, code: true, nameFa: true } },
        unit: { select: { id: true, code: true, nameFa: true, departmentCode: true } },
      },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('حساب کاربری یافت نشد یا غیرفعال است.');
    }
    const role = user.role as AppRole;
    return {
      ...user,
      email: user.privateInfo?.email ?? null,
      totpEnabled: user.privateInfo?.totpEnabled ?? false,
      lastLoginAt: user.privateInfo?.lastLoginAt ?? null,
      permissions: ROLE_PERMISSIONS[role],
    };
  }

  async listMySessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastRotatedAt: 'desc' },
      select: {
        id: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        lastRotatedAt: true,
        expiresAt: true,
      },
    });
  }

  async revokeMySession(sessionId: string, actor: AuthenticatedPrincipal) {
    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId: actor.userId },
    });
    if (!session) {
      throw new BadRequestException('نشست مورد نظر یافت نشد.');
    }
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date(), revokeReason: 'USER_REVOKED' },
    });
    await this.revokeSessionInCache(sessionId);
    return { revoked: true };
  }

  async requestPasswordReset(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const privateInfo = await this.prisma.userPrivateInfo.findUnique({ where: { email } });
    // Always return generic response to prevent account enumeration.
    if (privateInfo) {
      const rawToken = generateSecureToken(32);
      await this.prisma.passwordResetToken.create({
        data: {
          userId: privateInfo.userId,
          tokenHash: sha256Hex(rawToken),
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
      });
      await this.logAuthEvent(
        privateInfo.userId,
        'PASSWORD_RESET_REQUESTED',
        privateInfo.userId,
        'Single-use password reset token generated',
      );
      const origins = this.config.get('CORS_ALLOWED_ORIGINS', { infer: true }) ?? [];
      const baseUrl = origins[0] ?? 'http://localhost:3000';
      const resetLink = `${baseUrl.replace(/\/+$/, '')}/#reset-password?token=${encodeURIComponent(rawToken)}`;
      const emailResult = await dispatchEmailWebhook(
        {
          to: email,
          subject: 'بازیابی رمز عبور بارگُنج (BARGONJ)',
          text: `برای تنظیم رمز عبور جدید، از توکن زیر یا لینک امن استفاده کنید (اعتبار ۳۰ دقیقه):\n\nلینک: ${resetLink}\nتوکن: ${rawToken}`,
          template: 'password_reset',
        },
        {
          webhookUrl: this.config.get('INTERNAL_EMAIL_WEBHOOK_URL', { infer: true }),
          apiKey: this.config.get('INTERNAL_EMAIL_API_KEY', { infer: true }),
          nodeEnv: this.config.get('NODE_ENV', { infer: true }),
        },
      );
      if (!emailResult.delivered) {
        await this.logAuthEvent(
          privateInfo.userId,
          'PASSWORD_RESET_EMAIL_SKIPPED',
          privateInfo.userId,
          `Email delivery unavailable: ${emailResult.error ?? 'not configured'}`,
        );
      }
      // In development/test only, return hint for integration testing without an SMTP server.
      if (this.config.get('NODE_ENV', { infer: true }) === 'development') {
        return {
          accepted: true,
          emailDelivered: emailResult.delivered,
          message: emailResult.delivered
            ? 'لینک بازیابی رمز عبور به ایمیل سازمانی ارسال شد.'
            : 'در صورت وجود حساب، لینک بازیابی رمز عبور ارسال می‌شود.',
          devResetToken: rawToken,
        };
      }
    }
    return {
      accepted: true,
      message: 'در صورت وجود حساب، لینک بازیابی رمز عبور ارسال می‌شود.',
    };
  }

  async getRegistrationPolicy() {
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

  async submitRegistrationRequest(dto: RegisterRequestDto) {
    const policy = await this.getRegistrationPolicy();
    if (!policy.allowDirectRegistration) {
      throw new ForbiddenException(
        'درخواست ثبت‌نام مستقیم در حال حاضر توسط مدیر سازمان غیرفعال است. لطفاً از لینک دعوت‌نامه سازمانی استفاده کنید.',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const employeeCode = dto.employeeCode.trim().toUpperCase();
    const allowedDomains = this.config.get('ALLOWED_EMAIL_DOMAINS', { infer: true }) ?? [];
    if (allowedDomains.length > 0) {
      const domain = email.split('@')[1]?.toLowerCase() ?? '';
      if (!allowedDomains.includes(domain)) {
        throw new ForbiddenException('دامنه ایمیل واردشده جزو دامنه‌های مجاز سازمانی نیست.');
      }
    }

    const [existingEmail, existingCode, pendingRequest] = await Promise.all([
      this.prisma.userPrivateInfo.findUnique({ where: { email } }),
      this.prisma.user.findUnique({ where: { employeeCode } }),
      this.prisma.registrationRequest.findFirst({
        where: {
          status: 'pending_review',
          OR: [{ email }, { employeeCode }],
        },
      }),
    ]);
    if (existingEmail || existingCode) {
      throw new ConflictException('حساب کاربری با این ایمیل یا کد پرسنلی از قبل ثبت شده است.');
    }
    if (pendingRequest) {
      throw new ConflictException('درخواست عضویت فعالی برای این ایمیل یا کد پرسنلی در صف بررسی است.');
    }

    const defaultCompany = await this.prisma.company.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });

    const created = await this.prisma.registrationRequest.create({
      data: {
        companyId: defaultCompany?.id ?? null,
        email,
        employeeCode,
        displayName: dto.displayName.trim(),
        phone: dto.phone?.trim() || null,
        department: dto.department?.trim() || 'general',
        jobTitle: dto.jobTitle?.trim() || null,
        status: 'pending_review',
      },
      select: {
        id: true,
        email: true,
        employeeCode: true,
        displayName: true,
        department: true,
        status: true,
        createdAt: true,
      },
    });
    await this.logAuthEvent(
      null,
      'REGISTRATION_REQUEST_SUBMITTED',
      created.id,
      `Registration request submitted for ${employeeCode}`,
    );
    return created;
  }

  async completeOnboarding(actor: AuthenticatedPrincipal) {
    const now = new Date();
    const updated = await this.prisma.user.update({
      where: { id: actor.userId },
      data: { onboardingCompletedAt: now },
      select: { id: true, onboardingCompletedAt: true },
    });
    await this.logAuthEvent(
      actor.userId,
      'ONBOARDING_COMPLETED',
      actor.userId,
      'Employee completed initial onboarding wizard',
    );
    return {
      completed: true,
      onboardingCompletedAt: updated.onboardingCompletedAt,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const check = validatePasswordStrength(dto.newPassword);
    if (!check.ok) throw new BadRequestException(check.reason);

    const tokenHash = sha256Hex(dto.token.trim());
    const resetRecord = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt <= new Date()) {
      throw new BadRequestException('لینک بازیابی رمز عبور نامعتبر یا منقضی شده است.');
    }

    await this.prisma.$transaction([
      this.prisma.userPrivateInfo.update({
        where: { userId: resetRecord.userId },
        data: {
          passwordHash: hashPassword(dto.newPassword),
          passwordUpdatedAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: resetRecord.userId },
        data: { mustChangePassword: false },
      }),
    ]);

    await this.logoutAllSessions(resetRecord.userId, resetRecord.userId, 'PASSWORD_RESET');
    return { reset: true };
  }

  async changePassword(dto: ChangePasswordDto, actor: AuthenticatedPrincipal) {
    const check = validatePasswordStrength(dto.newPassword);
    if (!check.ok) throw new BadRequestException(check.reason);

    const info = await this.prisma.userPrivateInfo.findUnique({ where: { userId: actor.userId } });
    if (!info || !verifyPassword(dto.currentPassword, info.passwordHash)) {
      throw new UnauthorizedException('رمز عبور فعلی صحیح نیست.');
    }

    await this.prisma.$transaction([
      this.prisma.userPrivateInfo.update({
        where: { userId: actor.userId },
        data: {
          passwordHash: hashPassword(dto.newPassword),
          passwordUpdatedAt: new Date(),
        },
      }),
      this.prisma.user.update({
        where: { id: actor.userId },
        data: { mustChangePassword: false },
      }),
    ]);

    await this.logoutAllSessions(actor.userId, actor.userId, 'PASSWORD_CHANGED');
    return { changed: true };
  }

  async setupTwoFactor(actor: AuthenticatedPrincipal) {
    const info = await this.prisma.userPrivateInfo.findUnique({ where: { userId: actor.userId } });
    if (!info) throw new BadRequestException('اطلاعات کاربری یافت نشد.');

    const secret = generateTotpSecret();
    const encKey = this.config.get('AUTH_ENCRYPTION_KEY', { infer: true });
    await this.prisma.userPrivateInfo.update({
      where: { userId: actor.userId },
      data: {
        totpSecretEncrypted: encryptSecret(secret, encKey),
        totpEnabled: false,
      },
    });

    const otpAuthUri = buildOtpAuthUri({
      issuer: 'BARGONJ-SOLICO',
      accountName: info.email ?? actor.userId,
      secret,
    });
    return { secret, otpAuthUri };
  }

  async enableTwoFactor(code: string, actor: AuthenticatedPrincipal) {
    const info = await this.prisma.userPrivateInfo.findUnique({ where: { userId: actor.userId } });
    if (!info?.totpSecretEncrypted) {
      throw new BadRequestException('ابتدا راه‌اندازی احراز هویت دومرحله‌ای را آغاز کنید.');
    }
    const encKey = this.config.get('AUTH_ENCRYPTION_KEY', { infer: true });
    const secret = decryptSecret(info.totpSecretEncrypted, encKey);
    if (!verifyTotpCode(secret, code)) {
      throw new BadRequestException('کد ۶ رقمی واردشده صحیح نیست.');
    }

    const { plainCodes, hashedCodes } = generateRecoveryCodes(8);
    await this.prisma.userPrivateInfo.update({
      where: { userId: actor.userId },
      data: {
        totpEnabled: true,
        totpRecoveryCodesHash: hashedCodes,
      },
    });
    await this.logAuthEvent(actor.userId, '2FA_ENABLED', actor.userId, 'TOTP 2FA enabled');
    return { enabled: true, recoveryCodes: plainCodes };
  }

  async disableTwoFactor(dto: DisableTotpDto, actor: AuthenticatedPrincipal) {
    if (
      this.config.get('REQUIRE_ADMIN_2FA', { infer: true }) &&
      isAdminRoleRequiring2Fa(actor.role)
    ) {
      throw new ForbiddenException('غیرفعال‌سازی احراز هویت دومرحله‌ای برای مدیران مجاز نیست.');
    }

    const info = await this.prisma.userPrivateInfo.findUnique({ where: { userId: actor.userId } });
    if (!info?.totpSecretEncrypted || !verifyPassword(dto.password, info.passwordHash)) {
      throw new UnauthorizedException('رمز عبور نامعتبر است.');
    }
    const encKey = this.config.get('AUTH_ENCRYPTION_KEY', { infer: true });
    const secret = decryptSecret(info.totpSecretEncrypted, encKey);
    if (!verifyTotpCode(secret, dto.code)) {
      throw new BadRequestException('کد ۶ رقمی نامعتبر است.');
    }

    await this.prisma.userPrivateInfo.update({
      where: { userId: actor.userId },
      data: {
        totpEnabled: false,
        totpSecretEncrypted: null,
        totpRecoveryCodesHash: [],
      },
    });
    await this.logAuthEvent(actor.userId, '2FA_DISABLED', actor.userId, 'TOTP 2FA disabled');
    return { enabled: false };
  }

  async acceptInvite(dto: AcceptInviteDto) {
    const check = validatePasswordStrength(dto.password);
    if (!check.ok) throw new BadRequestException(check.reason);

    const tokenHash = sha256Hex(dto.token.trim());
    const invite = await this.prisma.employeeInvite.findUnique({ where: { tokenHash } });
    if (!invite || invite.acceptedAt || invite.expiresAt <= new Date()) {
      throw new BadRequestException('دعوت‌نامه نامعتبر یا منقضی شده است.');
    }

    const allowedDomains = this.config.get('ALLOWED_EMAIL_DOMAINS', { infer: true });
    if (allowedDomains.length > 0) {
      const domain = invite.email.split('@')[1]?.toLowerCase() ?? '';
      if (!allowedDomains.includes(domain)) {
        throw new ForbiddenException('دامنه ایمیل دعوت‌نامه مجاز نیست.');
      }
    }

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          employeeCode: invite.employeeCode,
          displayName: invite.displayName,
          role: invite.role,
          companyId: invite.companyId,
          branchId: invite.branchId,
          unitId: invite.unitId,
          department: invite.department,
          employmentStatus: EmploymentStatus.active,
          isActive: true,
          privateInfo: {
            create: {
              email: invite.email.toLowerCase(),
              passwordHash: hashPassword(dto.password),
              passwordUpdatedAt: new Date(),
            },
          },
        },
        select: { id: true, employeeCode: true, displayName: true, role: true },
      });

      await tx.employeeInvite.update({
        where: { id: invite.id },
        data: { acceptedAt: new Date() },
      });

      if (invite.role === UserRole.super_admin) {
        await tx.adminRegistry.create({
          data: { userId: user.id, grantedByUserId: invite.invitedByUserId },
        });
      }
      return user;
    });

    await this.logAuthEvent(
      createdUser.id,
      'INVITE_ACCEPTED',
      createdUser.id,
      `Employee activated via invite with code ${createdUser.employeeCode}`,
    );
    return { activated: true, user: createdUser };
  }

  /**
   * One-time secure first Super Admin bootstrap.
   * Requires SUPER_ADMIN_BOOTSTRAP_TOKEN from server env and locks permanently once any super_admin exists.
   */
  async bootstrapFirstSuperAdmin(dto: BootstrapSuperAdminDto) {
    const expectedToken = this.config.get('SUPER_ADMIN_BOOTSTRAP_TOKEN', { infer: true });
    if (!expectedToken) {
      throw new ForbiddenException('راه‌اندازی اولیه Super Admin از طریق وب غیرفعال است.');
    }

    const providedBuf = Buffer.from(dto.bootstrapToken, 'utf8');
    const expectedBuf = Buffer.from(expectedToken, 'utf8');
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      throw new UnauthorizedException('توکن راه‌اندازی اولیه نامعتبر است.');
    }

    const strength = validatePasswordStrength(dto.password);
    if (!strength.ok) throw new BadRequestException(strength.reason);

    const existingSuperAdmin = await this.prisma.user.count({
      where: { role: UserRole.super_admin, isActive: true },
    });
    if (existingSuperAdmin > 0) {
      throw new ConflictException('مدیر ارشد اولیه قبلاً ایجاد شده و این مسیر قفل است.');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          employeeCode: dto.employeeCode.trim(),
          displayName: dto.displayName.trim(),
          role: UserRole.super_admin,
          department: 'executive',
          employmentStatus: EmploymentStatus.active,
          isActive: true,
          privateInfo: {
            create: {
              email: dto.email.trim().toLowerCase(),
              passwordHash: hashPassword(dto.password),
              passwordUpdatedAt: new Date(),
            },
          },
          adminRegistry: { create: {} },
        },
        select: { id: true, employeeCode: true, displayName: true, role: true },
      });
      return user;
    });

    await this.logAuthEvent(
      created.id,
      'SUPER_ADMIN_BOOTSTRAPPED',
      created.id,
      'First Super Admin created securely via one-time bootstrap token',
    );
    return { bootstrapped: true, user: created };
  }

  getSsoProviders(): SsoProviderMetadata[] {
    return [
      { id: 'oidc-corporate', labelFa: 'ورود سازمانی (OIDC / Azure AD)', protocol: 'oidc', enabled: false },
      { id: 'saml-corporate', labelFa: 'ورود یکپارچه سازمانی (SAML 2.0)', protocol: 'saml', enabled: false },
    ];
  }
}
