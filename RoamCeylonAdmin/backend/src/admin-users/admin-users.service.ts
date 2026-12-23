import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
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
      // Never allow role escalation or switching an already-assigned real role.
      const nextRole = isRealRole(existing.role)
        ? existing.role
        : (validatedRole ?? existing.role);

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
    }

    // 2. Create new if not found — a valid partner/admin role is mandatory.
    if (!validatedRole) {
      throw new BadRequestException(
        'A valid partner role is required to create an admin user.',
      );
    }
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
  }

  async findById(userId: string) {
    const user = await this.prisma.adminUser.findUnique({
      where: { id: userId },
    });
    return user ? { ...user, userId: user.id } : undefined;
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
  }

  async deleteProfile(userId: string) {
    try {
      await this.prisma.adminUser.delete({
        where: { id: userId },
      });
      this.logger.log(`Admin user deleted: ${userId}`);
      return { success: true };
    } catch (error) {
      this.logger.warn(`Failed to delete admin user ${userId}: ${error}`);
      return { success: false };
    }
  }

  async findAll() {
    const users = await this.prisma.adminUser.findMany();
    return users.map((user) => ({ ...user, userId: user.id }));
  }
}
