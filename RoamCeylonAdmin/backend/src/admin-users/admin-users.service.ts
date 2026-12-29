import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

const ALLOWED_PARTNER_ROLES = new Set([
  'hotel_manager',
  'activity_provider',
  'activity_manager',
  'shop_partner',
  'tour_guide',
]);
const PRIVILEGED_ROLES = new Set(['admin', 'super_admin']);
const SYSTEM_ROLES = new Set(['user', 'me', 'anonymous', 'public']);

export interface AdminUser {
  id: string;
  userId: string; // Used for frontend state mapping (sub claim)
  email: string | null;
  name: string | null;
  phoneNumber: string | null;
  profile_picture: string | null;
  role: string;
  preferences: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Upserts the admin user record on every login.
   * If the user already exists, merges non-empty fields.
   */
  async sync(
    userId: string, // Nhost sub claim
    dto: {
      email?: string;
      name?: string;
      phoneNumber?: string;
      role?: string;
      profile_picture?: string;
      preferences?: Record<string, unknown> | null;
    },
    jwtRole?: string,
  ) {
    // Reject attempts to self-assign privileged roles via the request body.
    // Privileged roles (`admin`, `super_admin`) are only trusted from the
    // cryptographically verified JWT claim (`jwtRole`).
    if (dto.role && PRIVILEGED_ROLES.has(dto.role) && dto.role !== jwtRole) {
      throw new ForbiddenException(
        'Cannot self-assign a privileged administrative role.',
      );
    }

    const resolveIncomingRole = (): string | undefined => {
      if (dto.role && ALLOWED_PARTNER_ROLES.has(dto.role)) {
        return dto.role;
      }
      if (
        jwtRole &&
        (ALLOWED_PARTNER_ROLES.has(jwtRole) || PRIVILEGED_ROLES.has(jwtRole))
      ) {
        return jwtRole;
      }
      return undefined;
    };

    const validatedRole = resolveIncomingRole();
    const isRealRole = (role?: string) =>
      !!role && !SYSTEM_ROLES.has(role);

    let existing = await this.prisma.adminUser.findUnique({
      where: { id: userId },
    });

    if (!existing && dto.email) {
      existing = await this.prisma.adminUser.findUnique({
        where: { email: dto.email },
      });
    }

    if (existing) {
      if (existing.deletedAt) {
        throw new ForbiddenException(
          'This account has been deactivated. Contact support to restore it.',
        );
      }

      // Never allow role escalation or switching an already-assigned real role.
      const nextRole = isRealRole(existing.role)
        ? existing.role
        : (validatedRole ?? existing.role);

      try {
        const updated = await this.prisma.adminUser.update({
          where: { id: existing.id },
          data: {
            email: dto.email || existing.email,
            name: dto.name || existing.name,
            phoneNumber: dto.phoneNumber || existing.phoneNumber,
            profile_picture: dto.profile_picture || existing.profile_picture,
            preferences: (dto.preferences ??
              existing.preferences) as Prisma.InputJsonValue,
            role: nextRole,
          },
        });
        this.logger.log(
          `Admin user updated: ${updated.email} (role: ${updated.role})`,
        );
        return { ...updated, userId: updated.id };
      } catch (error) {
        this.handleUniqueConstraintError(error);
        throw error;
      }
    }

    // 2. Create new if not found — a valid partner/admin role is mandatory.
    if (!validatedRole) {
      throw new BadRequestException(
        'A valid partner role is required to create an admin user.',
      );
    }
    try {
      const created = await this.prisma.adminUser.create({
        data: {
          id: userId,
          email: dto.email || null,
          name: dto.name || null,
          phoneNumber: dto.phoneNumber || null,
          profile_picture: dto.profile_picture || null,
          role: validatedRole,
          preferences: (dto.preferences ??
            Prisma.DbNull) as Prisma.InputJsonValue,
        },
      });

      this.logger.log(
        `Admin user created: ${created.email} (role: ${created.role})`,
      );
      return { ...created, userId: created.id };
    } catch (error) {
      this.handleUniqueConstraintError(error);
      throw error;
    }
  }

  private handleUniqueConstraintError(error: unknown): void {
    const code =
      error instanceof Prisma.PrismaClientKnownRequestError
        ? error.code
        : error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : undefined;
    if (code === 'P2002') {
      const meta =
        error && typeof error === 'object' && 'meta' in error
          ? (error as { meta?: { target?: string[] | string } }).meta
          : undefined;
      const target = Array.isArray(meta?.target)
        ? meta.target.join(',')
        : String(meta?.target ?? '');
      if (target.toLowerCase().includes('email')) {
        throw new ConflictException(
          'This email address is already in use by another account.',
        );
      }
      throw new ConflictException(
        'This phone number is already in use by another account.',
      );
    }
  }

  async findById(userId: string) {
    const user = await this.prisma.adminUser.findUnique({
      where: { id: userId },
    });
    if (!user || user.deletedAt) return undefined;
    return { ...user, userId: user.id };
  }

  async updateProfile(
    userId: string,
    dto: {
      name?: string;
      phoneNumber?: string;
      profile_picture?: string;
      preferences?: Record<string, unknown> | null;
    },
  ) {
    try {
      const updated = await this.prisma.adminUser.update({
        where: { id: userId },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.phoneNumber !== undefined && { phoneNumber: dto.phoneNumber }),
          ...(dto.profile_picture !== undefined && {
            profile_picture: dto.profile_picture,
          }),
          ...(dto.preferences !== undefined && {
            preferences: (dto.preferences ??
              Prisma.DbNull) as Prisma.InputJsonValue,
          }),
        },
      });
      this.logger.log(`Admin user profile updated: ${updated.email}`);
      return { ...updated, userId: updated.id };
    } catch (error) {
      this.handleUniqueConstraintError(error);
      throw error;
    }
  }

  /**
   * Soft-deletes a partner account: sets `deletedAt` in `admin_users`,
   * disables the Nhost Auth user, and revokes active refresh tokens.
   */
  async deleteProfile(userId: string) {
    const now = new Date();
    try {
      await this.prisma.adminUser.update({
        where: { id: userId },
        data: { deletedAt: now },
      });
      this.logger.log(`Admin user soft-deleted in DB: ${userId}`);
    } catch (error) {
      this.logger.warn(`Failed to soft-delete admin user ${userId}: ${error}`);
      return { success: false };
    }

    try {
      await this.prisma.$executeRaw`UPDATE auth.users SET disabled = true WHERE id = ${userId}::uuid`;
      this.logger.log(`Nhost auth.users row disabled: ${userId}`);
    } catch (sqlErr) {
      this.logger.warn(
        `Failed to disable Nhost auth.users row for ${userId}: ${sqlErr}`,
      );
    }

    try {
      await this.prisma.$executeRaw`DELETE FROM auth.refresh_tokens WHERE user_id = ${userId}::uuid`;
      this.logger.log(`Nhost refresh tokens revoked for: ${userId}`);
    } catch (sqlErr) {
      this.logger.warn(
        `Failed to revoke refresh tokens for ${userId}: ${sqlErr}`,
      );
    }

    return { success: true };
  }

  /**
   * Lists soft-deleted accounts (oldest deactivation first) with days elapsed.
   */
  async findDeactivated() {
    const users = await this.prisma.adminUser.findMany({
      where: { deletedAt: { not: null } },
      orderBy: { deletedAt: 'asc' },
    });
    const nowMs = Date.now();
    return users.map((user) => {
      const deletedMs = user.deletedAt ? user.deletedAt.getTime() : nowMs;
      const daysSinceDeleted = Math.max(
        0,
        Math.floor((nowMs - deletedMs) / 86_400_000),
      );
      return {
        ...user,
        userId: user.id,
        daysSinceDeleted,
      };
    });
  }

  /**
   * Restores a soft-deleted account and re-enables its Nhost Auth user.
   */
  async restoreProfile(userId: string) {
    const existing = await this.prisma.adminUser.findUnique({
      where: { id: userId },
    });
    if (!existing) {
      throw new NotFoundException(`Admin user "${userId}" not found`);
    }

    const updated = await this.prisma.adminUser.update({
      where: { id: userId },
      data: { deletedAt: null },
    });
    this.logger.log(`Admin user restored in DB: ${userId}`);

    try {
      await this.prisma.$executeRaw`UPDATE auth.users SET disabled = false WHERE id = ${userId}::uuid`;
      this.logger.log(`Nhost auth.users row re-enabled: ${userId}`);
    } catch (sqlErr) {
      this.logger.warn(
        `Failed to re-enable Nhost auth.users row for ${userId}: ${sqlErr}`,
      );
    }

    return { success: true, data: { ...updated, userId: updated.id } };
  }

  /**
   * Permanently deletes a partner account from both `admin_users` and Nhost `auth.users`.
   */
  async permanentlyDeleteProfile(userId: string) {
    const existing = await this.prisma.adminUser.findUnique({
      where: { id: userId },
    });
    if (!existing) {
      throw new NotFoundException(`Admin user "${userId}" not found`);
    }

    await this.prisma.adminUser.delete({
      where: { id: userId },
    });
    this.logger.log(`Admin user permanently deleted from DB: ${userId}`);

    // Delete the Nhost Auth user directly in PostgreSQL, with Hasura GraphQL fallback.
    let deletedFromAuth = false;
    try {
      await this.prisma.$executeRaw`DELETE FROM auth.users WHERE id = ${userId}::uuid`;
      deletedFromAuth = true;
      this.logger.log(`Nhost auth.users row deleted via SQL: ${userId}`);
    } catch (sqlErr) {
      this.logger.warn(
        `Direct SQL delete from auth.users failed for ${userId}: ${sqlErr}. Trying Hasura GraphQL fallback…`,
      );
    }

    if (!deletedFromAuth) {
      const subdomain = process.env.NHOST_SUBDOMAIN;
      const region = process.env.NHOST_REGION;
      const adminSecret = process.env.NHOST_ADMIN_SECRET;
      if (subdomain && region && adminSecret) {
        try {
          const graphqlUrl = `https://${subdomain}.hasura.${region}.nhost.run/v1/graphql`;
          const res = await fetch(graphqlUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-hasura-admin-secret': adminSecret,
            },
            body: JSON.stringify({
              query: `mutation($id: uuid!) { deleteUser(id: $id) { id } }`,
              variables: { id: userId },
            }),
          });
          if (!res.ok) {
            this.logger.warn(
              `Nhost deleteUser HTTP ${res.status} for ${userId}: ${await res.text().catch(() => '')}`,
            );
          } else {
            const json = (await res.json().catch(() => null)) as {
              errors?: unknown[];
            } | null;
            if (json?.errors?.length) {
              this.logger.warn(
                `Nhost deleteUser GraphQL errors for ${userId}: ${JSON.stringify(json.errors)}`,
              );
            } else {
              this.logger.log(`Nhost Auth user deleted via GraphQL: ${userId}`);
            }
          }
        } catch (nhostErr) {
          this.logger.warn(
            `Failed to delete Nhost Auth user ${userId}: ${nhostErr}`,
          );
        }
      } else {
        this.logger.warn(
          `Skipping Nhost deleteUser GraphQL fallback for ${userId}: NHOST_SUBDOMAIN/NHOST_REGION/NHOST_ADMIN_SECRET not configured.`,
        );
      }
    }

    return { success: true };
  }

  async findAll() {
    const users = await this.prisma.adminUser.findMany({
      where: { deletedAt: null },
    });
    return users.map((user) => ({ ...user, userId: user.id }));
  }
}
