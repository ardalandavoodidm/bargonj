import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AppRole, OrgScope, Permission } from '../rbac/rbac.constants';

export type { AppRole, OrgScope, Permission };

export interface AuthenticatedPrincipal extends OrgScope {
  userId: string;
  sessionId: string;
  email?: string;
  employeeCode?: string;
  role: AppRole;
  displayName?: string;
}

export const IS_PUBLIC_KEY = 'bargonj:isPublic';
export const ROLES_KEY = 'bargonj:roles';
export const PERMISSIONS_KEY = 'bargonj:permissions';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Roles = (...roles: AppRole[]) => SetMetadata(ROLES_KEY, roles);
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedPrincipal | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthenticatedPrincipal }>();
    return request.user;
  },
);
