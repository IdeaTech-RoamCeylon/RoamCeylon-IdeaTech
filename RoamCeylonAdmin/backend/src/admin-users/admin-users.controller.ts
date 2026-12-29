import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
  Logger,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Request } from 'express';
import { IsOptional, IsString, IsObject } from 'class-validator';
import { NhostJwtGuard } from '../common/guards/nhost-jwt.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { AdminUsersService } from './admin-users.service';

interface AuthRequest extends Request {
  user: { userId: string; role: string };
}

// NOTE: these decorators are required — the global ValidationPipe runs with
// `whitelist: true`, which strips any property that has no class-validator
// decorator. Without them, name/email/phoneNumber/role are silently dropped.
export class SyncAdminUserDto {
  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  role?: string;
}

export class UpdateAdminProfileDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  profile_picture?: string;

  @IsOptional()
  @IsObject()
  preferences?: Record<string, unknown>;
}

@Controller('admin-users')
export class AdminUsersController {
  private readonly logger = new Logger(AdminUsersController.name);

  constructor(private readonly adminUsersService: AdminUsersService) {}

  /**
   * POST /admin-users/sync
   *
   * Called by the mobile app on every login to upsert the admin user's
   * profile. Extracts the userId from the JWT and merges it with the
   * body payload (name, email, phoneNumber, role).
   */
  @UseGuards(NhostJwtGuard)
  @Post('sync')
  @HttpCode(HttpStatus.OK)
  sync(@Req() req: AuthRequest, @Body() dto: SyncAdminUserDto) {
    const { userId, role: jwtRole } = req.user;
    this.logger.log(`Syncing admin user ${userId} (${dto.email})`);
    return this.adminUsersService.sync(userId, dto, jwtRole);
  }

  /**
   * GET /admin-users/me
   *
   * Returns the current authenticated user's profile.
   */
  @UseGuards(NhostJwtGuard)
  @Get('me')
  async getMe(@Req() req: AuthRequest) {
    const { userId } = req.user;
    this.logger.log(`Fetching profile for user ${userId}`);
    const user = await this.adminUsersService.findById(userId);
    return { data: user || {} };
  }

  /**
   * PATCH /admin-users/me
   *
   * Updates the current authenticated user's profile fields.
   */
  @UseGuards(NhostJwtGuard)
  @Patch('me')
  async updateMe(
    @Req() req: AuthRequest,
    @Body() dto: UpdateAdminProfileDto,
  ) {
    const { userId } = req.user;
    this.logger.log(`Updating profile for user ${userId}`);
    const updated = await this.adminUsersService.updateProfile(userId, dto);
    return { data: updated };
  }

  /**
   * DELETE /admin-users/me
   *
   * Soft-deletes (deactivates) the current authenticated user's profile.
   */
  @UseGuards(NhostJwtGuard)
  @Delete('me')
  async deleteMe(@Req() req: AuthRequest) {
    const { userId } = req.user;
    this.logger.log(`Soft-deleting profile for user ${userId}`);
    const result = await this.adminUsersService.deleteProfile(userId);
    return result;
  }

  /**
   * GET /admin-users/deactivated
   *
   * Lists soft-deleted accounts for the admin portal with days since deletion.
   */
  @UseGuards(AdminGuard)
  @Get('deactivated')
  async listDeactivated() {
    const data = await this.adminUsersService.findDeactivated();
    return { data };
  }

  /**
   * POST /admin-users/:id/restore
   *
   * Restores a soft-deleted partner account and re-enables its Nhost Auth user.
   */
  @UseGuards(AdminGuard)
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id') id: string) {
    this.logger.log(`Admin restoring account ${id}`);
    return this.adminUsersService.restoreProfile(id);
  }

  /**
   * DELETE /admin-users/:id/permanent
   *
   * Permanently deletes a partner account from both `admin_users` and Nhost `auth.users`.
   */
  @UseGuards(AdminGuard)
  @Delete(':id/permanent')
  permanentlyDelete(@Param('id') id: string) {
    this.logger.log(`Admin permanently deleting account ${id}`);
    return this.adminUsersService.permanentlyDeleteProfile(id);
  }
}
