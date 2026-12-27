import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { verifyHs256JwtPayload } from '../crypto/security.utils';
import {
  AuthenticatedPrincipal,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  ROLES_KEY,
} from '../decorators/auth.decorators';
import type { ValidatedEnv } from '../env/env.schema';
import { AppRole, hasPermission, isValidAppRole, Permission } from '../rbac/rbac.constants';
import { RedisService } from '../../infrastructure/redis/redis.module';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<ValidatedEnv, true>,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedPrincipal }>();
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('توکن احراز هویت ارسال نشده است.');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('توکن احراز هویت خالی است.');
    }

    let payload: Record<string, unknown>;
    try {
      payload = verifyHs256JwtPayload(
        token,
        this.config.get('JWT_SECRET', { infer: true }),
        this.config.get('JWT_ISSUER', { infer: true }),
        this.config.get('JWT_AUDIENCE', { infer: true }),
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : 'INVALID';
      if (code === 'TOKEN_EXPIRED') {
        throw new UnauthorizedException('نشست کاربری منقضی شده است.');
      }
      throw new UnauthorizedException('توکن احراز هویت معتبر نیست.');
    }

    if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
      throw new UnauthorizedException('شناسه کاربر در توکن یافت نشد.');
    }
    if (typeof payload.sid !== 'string' || !payload.sid.trim()) {
      throw new UnauthorizedException('شناسه نشست در توکن یافت نشد.');
    }
    if (!isValidAppRole(payload.role)) {
      throw new UnauthorizedException('نقش کاربر در توکن معتبر نیست.');
    }

    // Immediate revocation check via Redis (revoked session or deactivated user).
    const isRevoked = await this.redis.getJson<boolean>(`revoked_session:${payload.sid}`);
    if (isRevoked) {
      throw new UnauthorizedException('این نشست کاربری لغو شده است. لطفاً دوباره وارد شوید.');
    }

    request.user = {
      userId: payload.sub,
      sessionId: payload.sid,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      employeeCode: typeof payload.employeeCode === 'string' ? payload.employeeCode : undefined,
      role: payload.role,
      displayName: typeof payload.displayName === 'string' ? payload.displayName : undefined,
      companyId: typeof payload.companyId === 'string' ? payload.companyId : null,
      branchId: typeof payload.branchId === 'string' ? payload.branchId : null,
      unitId: typeof payload.unitId === 'string' ? payload.unitId : null,
      department: typeof payload.department === 'string' ? payload.department : null,
    };
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const requiredRoles = this.reflector.getAllAndOverride<AppRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (
      (!requiredRoles || requiredRoles.length === 0) &&
      (!requiredPermissions || requiredPermissions.length === 0)
    ) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedPrincipal }>();
    if (!request.user) {
      throw new UnauthorizedException('ابتدا وارد حساب کاربری شوید.');
    }

    if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(request.user.role)) {
      throw new ForbiddenException('شما دسترسی لازم برای این عملیات را ندارید.');
    }

    if (requiredPermissions && requiredPermissions.length > 0) {
      const missing = requiredPermissions.find((perm) => !hasPermission(request.user!.role, perm));
      if (missing) {
        throw new ForbiddenException('مجوز انجام این عملیات برای نقش شما تعریف نشده است.');
      }
    }

    return true;
  }
}
