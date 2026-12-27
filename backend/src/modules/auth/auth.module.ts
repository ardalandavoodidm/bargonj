import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  AuthenticatedPrincipal,
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators';
import {
  AcceptInviteDto,
  BootstrapSuperAdminDto,
  ChangePasswordDto,
  DisableTotpDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterRequestDto,
  ResetPasswordDto,
  VerifyTotpDto,
} from './auth.dto';
import { AuthService } from './auth.service';

const REFRESH_COOKIE_NAME = 'bargonj_rt';

function extractCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const [key, ...rest] = pair.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setRefreshCookie(res: Response, token: string): void {
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'strict' : 'lax',
      path: '/api/v1/auth',
      maxAge: 7 * 86_400_000,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @ApiOperation({ summary: 'Authenticate employee/admin with optional TOTP 2FA' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if ('refreshToken' in result && result.refreshToken) {
      this.setRefreshCookie(res, result.refreshToken);
      const { refreshToken: _hidden, ...safe } = result;
      void _hidden;
      return safe;
    }
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and issue a fresh short-lived access token' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken ?? extractCookie(req.headers.cookie, REFRESH_COOKIE_NAME);
    const result = await this.authService.refresh(token, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    this.setRefreshCookie(res, result.refreshToken);
    return {
      accessToken: result.accessToken,
      expiresInSeconds: result.expiresInSeconds,
    };
  }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke current session and clear HttpOnly refresh cookie' })
  async logout(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.clearRefreshCookie(res);
    return this.authService.logout(actor);
  }

  @Post('logout-all')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all active sessions for current user' })
  async logoutAll(
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.clearRefreshCookie(res);
    return this.authService.logoutAllSessions(actor.userId, actor.userId, 'USER_LOGOUT_ALL');
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Fetch real authenticated identity, role, permissions, and org scope' })
  getMe(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.authService.getMe(actor.userId);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions for authenticated user' })
  listSessions(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.authService.listMySessions(actor.userId);
  }

  @Delete('sessions/:sessionId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific active session owned by the user' })
  revokeSession(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.authService.revokeMySession(sessionId, actor);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password/forgot')
  @ApiOperation({ summary: 'Request password reset without account enumeration' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password/reset')
  @ApiOperation({ summary: 'Reset password via single-use hashed token and revoke sessions' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('password/change')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change password and revoke existing sessions' })
  changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.authService.changePassword(dto, actor);
  }

  @Post('2fa/setup')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize TOTP secret for authenticator app' })
  setup2fa(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.authService.setupTwoFactor(actor);
  }

  @Post('2fa/enable')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify TOTP code, enable 2FA, and return one-time recovery codes' })
  enable2fa(
    @Body() dto: VerifyTotpDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.authService.enableTwoFactor(dto.code, actor);
  }

  @Post('2fa/disable')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Disable TOTP 2FA (blocked for admin roles when enforced)' })
  disable2fa(
    @Body() dto: DisableTotpDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
  ) {
    return this.authService.disableTwoFactor(dto, actor);
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('invite/accept')
  @ApiOperation({ summary: 'Activate an organization-invited employee account (no public signup)' })
  acceptInvite(@Body() dto: AcceptInviteDto) {
    return this.authService.acceptInvite(dto);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('bootstrap')
  @ApiOperation({ summary: 'One-time first Super Admin setup (locks permanently once created)' })
  bootstrapSuperAdmin(@Body() dto: BootstrapSuperAdminDto) {
    return this.authService.bootstrapFirstSuperAdmin(dto);
  }

  @Public()
  @Get('registration-policy')
  @ApiOperation({ summary: 'Check whether organizational direct registration requests are enabled' })
  getRegistrationPolicy() {
    return this.authService.getRegistrationPolicy();
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register-request')
  @ApiOperation({ summary: 'Submit organizational membership registration request for admin review' })
  submitRegistrationRequest(@Body() dto: RegisterRequestDto) {
    return this.authService.submitRegistrationRequest(dto);
  }

  @Post('onboarding/complete')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Persist employee onboarding completion timestamp' })
  completeOnboarding(@CurrentUser() actor: AuthenticatedPrincipal) {
    return this.authService.completeOnboarding(actor);
  }

  @Public()
  @Get('sso/providers')
  @ApiOperation({ summary: 'List corporate SSO providers configured for future SAML/OIDC rollout' })
  getSsoProviders() {
    return this.authService.getSsoProviders();
  }
}

@Module({
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
