import {
  Controller,
  Get,
  Patch,
  Body,
  Req,
  UseGuards,
  Logger,
} from '@nestjs/common';
import {
  IsOptional,
  IsString,
  IsBoolean,
  IsEmail,
  IsDateString,
  IsObject,
} from 'class-validator';
import { UsersService } from './users.service';
import { NhostJwtGuard } from '../common/guards/nhost-jwt.guard';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsDateString()
  birthday?: string;

  @IsOptional()
  @IsString()
  gender?: string;

  @IsOptional()
  @IsObject()
  preferences?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  profile_picture?: string;

  @IsOptional()
  @IsBoolean()
  isLocal?: boolean;
}

@Controller('users')
@UseGuards(NhostJwtGuard)
export class UsersController {
  private readonly logger = new Logger(UsersController.name);

  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  async getMe(@Req() req: { user: { userId: string } }) {
    const userId = req.user.userId;
    this.logger.log(`Fetching profile for user ${userId}`);
    return this.usersService.getUser(userId);
  }

  @Patch('me')
  async updateMe(
    @Req() req: { user: { userId: string } },
    @Body() body: UpdateUserDto,
  ) {
    const userId = req.user.userId;
    this.logger.log(`Updating profile for user ${userId}`);
    return this.usersService.updateUser(userId, body);
  }

  @Get('me/tour-bookings')
  async getMyBookings(@Req() req: { user: { userId: string } }) {
    const userId = req.user.userId;
    this.logger.log(`Fetching tour bookings for user ${userId}`);
    return this.usersService.getUserBookings(userId);
  }
}
