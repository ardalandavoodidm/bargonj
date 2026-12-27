import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ description: 'Corporate email or unique employee code' })
  @IsString()
  @MinLength(2)
  @MaxLength(254)
  identifier!: string;

  @ApiProperty({ description: 'User password' })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ description: '6-digit TOTP code or recovery code when 2FA is enabled' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  totpCode?: string;
}

export class RefreshTokenDto {
  @ApiPropertyOptional({ description: 'Refresh token (if not supplied via HttpOnly cookie)' })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  token!: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  newPassword!: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  currentPassword!: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  newPassword!: string;
}

export class VerifyTotpDto {
  @ApiProperty({ description: '6-digit TOTP code from authenticator app' })
  @IsString()
  @MinLength(6)
  @MaxLength(16)
  code!: string;
}

export class DisableTotpDto {
  @ApiProperty()
  @IsString()
  password!: string;

  @ApiProperty()
  @IsString()
  code!: string;
}

export class AcceptInviteDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  token!: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;
}

export class BootstrapSuperAdminDto {
  @ApiProperty({ description: 'One-time bootstrap token matching SUPER_ADMIN_BOOTSTRAP_TOKEN env' })
  @IsString()
  @MinLength(24)
  bootstrapToken!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  employeeCode!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  displayName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class RegisterRequestDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  employeeCode!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  displayName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  jobTitle?: string;
}

