import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { Request } from 'express';
import {
  AuthenticatedUser,
  verifyNhostBearerToken,
} from './nhost-jwt.guard';

const ADMIN_ROLES = new Set(['admin', 'super_admin']);

function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * AdminGuard
 *
 * Restricts administrative endpoints (verification review, shop status
 * moderation, arbitrary push notification dispatch) to either:
 *  1. A server-to-server `x-admin-api-key` header matching `ADMIN_API_KEY`
 *     (or `NHOST_ADMIN_SECRET` as fallback), OR
 *  2. A valid cryptographically-verified Nhost JWT whose role is
 *     `admin` or `super_admin`.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  private readonly logger = new Logger(AdminGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();

    // 1. Check server-to-server admin API key header
    const rawKeyHeader = req.headers['x-admin-api-key'];
    const apiKey = Array.isArray(rawKeyHeader) ? rawKeyHeader[0] : rawKeyHeader;
    const expectedKey =
      process.env.ADMIN_API_KEY?.trim() ||
      process.env.NHOST_ADMIN_SECRET?.trim();

    if (apiKey) {
      if (expectedKey && safeEquals(apiKey, expectedKey)) {
        req.user = { userId: 'admin-panel', role: 'super_admin' };
        return true;
      }
      this.logger.warn('Rejected invalid x-admin-api-key');
      throw new UnauthorizedException('Invalid admin API key');
    }

    // 2. Otherwise require a valid Nhost JWT with admin / super_admin role
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
      throw new UnauthorizedException('Admin authentication required');
    }

    const user = verifyNhostBearerToken(authHeader);
    if (!ADMIN_ROLES.has(user.role)) {
      this.logger.warn(
        `Non-admin user ${user.userId} (role=${user.role}) denied access to admin route`,
      );
      throw new ForbiddenException('Admin access required');
    }

    req.user = user;
    return true;
  }
}
