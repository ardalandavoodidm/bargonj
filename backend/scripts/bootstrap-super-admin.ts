/**
 * Secure CLI Bootstrap for the first BARGONJ Super Admin account.
 *
 * - Contains ZERO hardcoded emails or passwords.
 * - Reads SUPER_ADMIN_EMAIL, SUPER_ADMIN_EMPLOYEE_CODE, SUPER_ADMIN_NAME, SUPER_ADMIN_PASSWORD
 *   strictly from environment variables.
 * - Refuses to run if an active super_admin already exists in PostgreSQL.
 */

import { EmploymentStatus, PrismaClient, UserRole } from '@prisma/client';
import { hashPassword, validatePasswordStrength } from '../src/common/crypto/security.utils';

async function main(): Promise<void> {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const employeeCode = process.env.SUPER_ADMIN_EMPLOYEE_CODE?.trim();
  const displayName = process.env.SUPER_ADMIN_NAME?.trim();
  const password = process.env.SUPER_ADMIN_PASSWORD;

  if (!email || !employeeCode || !displayName || !password) {
    throw new Error(
      'Missing required env vars: SUPER_ADMIN_EMAIL, SUPER_ADMIN_EMPLOYEE_CODE, SUPER_ADMIN_NAME, SUPER_ADMIN_PASSWORD.',
    );
  }

  const strength = validatePasswordStrength(password);
  if (!strength.ok) {
    throw new Error(`Weak password: ${strength.reason}`);
  }

  const prisma = new PrismaClient();
  try {
    const count = await prisma.user.count({
      where: { role: UserRole.super_admin, isActive: true },
    });
    if (count > 0) {
      throw new Error('Bootstrap aborted: an active super_admin already exists.');
    }

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          employeeCode,
          displayName,
          role: UserRole.super_admin,
          department: 'executive',
          employmentStatus: EmploymentStatus.active,
          isActive: true,
          privateInfo: {
            create: {
              email,
              passwordHash: hashPassword(password),
              passwordUpdatedAt: new Date(),
            },
          },
          adminRegistry: { create: {} },
        },
        select: { id: true, employeeCode: true, role: true },
      });

      await tx.activityLog.create({
        data: {
          actorUserId: created.id,
          action: 'SUPER_ADMIN_BOOTSTRAPPED_CLI',
          entityType: 'User',
          entityId: created.id,
          summary: `Initial super_admin created via CLI script (${employeeCode})`,
        },
      });
      return created;
    });

    console.log(
      `[BARGONJ Bootstrap] Initial super_admin created: id=${user.id}, employeeCode=${user.employeeCode}. Sign in and enable TOTP 2FA immediately.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[BARGONJ Bootstrap] Failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
