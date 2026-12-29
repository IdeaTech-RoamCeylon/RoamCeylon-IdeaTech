import { createHmac } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { NhostJwtGuard } from './nhost-jwt.guard';
import { AdminGuard } from './admin.guard';
import { AdminUsersService } from '../../admin-users/admin-users.service';
import { VerificationService } from '../../verification/verification.service';
import { HotelsService } from '../../hotels/hotels.service';
import { RoomsService } from '../../rooms/rooms.service';
import { ActivitiesService } from '../../activities/activities.service';
import { TourGuideService } from '../../tour-guide/tour-guide.service';

const TEST_SECRET = 'unit-test-super-secret-key-32bytes!';
const TEST_ADMIN_KEY = 'unit-test-admin-api-key';

function signJwt(
  payload: Record<string, unknown>,
  secret = TEST_SECRET,
  header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' },
): string {
  const b64url = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  const h = b64url(header);
  const p = b64url(payload);
  const sig = createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${sig}`;
}

function makeHttpContext(headers: Record<string, string | undefined>): {
  context: ExecutionContext;
  req: { headers: Record<string, string | undefined>; user?: unknown };
} {
  const req: { headers: Record<string, string | undefined>; user?: unknown } = {
    headers,
  };
  const context = {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
  return { context, req };
}

describe('Security Guards & Authorization Controls', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.NHOST_JWT_SECRET = JSON.stringify({
      type: 'HS256',
      key: TEST_SECRET,
    });
    process.env.ADMIN_API_KEY = TEST_ADMIN_KEY;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('NhostJwtGuard', () => {
    const guard = new NhostJwtGuard();
    const futureExp = Math.floor(Date.now() / 1000) + 3600;

    it('accepts a validly signed, unexpired Nhost JWT and attaches user', () => {
      const token = signJwt({
        sub: 'user-123',
        exp: futureExp,
        'https://hasura.io/jwt/claims': {
          'x-hasura-user-id': 'user-123',
          'x-hasura-default-role': 'shop_partner',
        },
      });
      const { context, req } = makeHttpContext({
        authorization: `Bearer ${token}`,
      });

      expect(guard.canActivate(context)).toBe(true);
      expect(req.user).toEqual({ userId: 'user-123', role: 'shop_partner' });
    });

    it('rejects a JWT with a tampered signature', () => {
      const token = signJwt({ sub: 'user-123', exp: futureExp }, 'wrong-secret');
      const { context } = makeHttpContext({ authorization: `Bearer ${token}` });
      expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    });

    it('rejects alg=none unsigned tokens', () => {
      const token = signJwt(
        { sub: 'user-123', exp: futureExp },
        TEST_SECRET,
        { alg: 'none', typ: 'JWT' },
      );
      const { context } = makeHttpContext({ authorization: `Bearer ${token}` });
      expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    });

    it('rejects expired JWTs', () => {
      const token = signJwt({
        sub: 'user-123',
        exp: Math.floor(Date.now() / 1000) - 60,
      });
      const { context } = makeHttpContext({ authorization: `Bearer ${token}` });
      expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    });

    it('rejects JWTs missing an exp claim', () => {
      const token = signJwt({ sub: 'user-123' });
      const { context } = makeHttpContext({ authorization: `Bearer ${token}` });
      expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    });

    it('rejects requests missing Authorization header', () => {
      const { context } = makeHttpContext({});
      expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    });

    it('fails closed when NHOST_JWT_SECRET is unset', () => {
      delete process.env.NHOST_JWT_SECRET;
      const token = signJwt({ sub: 'user-123', exp: futureExp });
      const { context } = makeHttpContext({ authorization: `Bearer ${token}` });
      expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    });
  });

  describe('AdminGuard', () => {
    const guard = new AdminGuard();
    const futureExp = Math.floor(Date.now() / 1000) + 3600;

    it('allows valid x-admin-api-key header', () => {
      const { context, req } = makeHttpContext({
        'x-admin-api-key': TEST_ADMIN_KEY,
      });
      expect(guard.canActivate(context)).toBe(true);
      expect(req.user).toEqual({ userId: 'admin-panel', role: 'super_admin' });
    });

    it('rejects invalid x-admin-api-key header with 401', () => {
      const { context } = makeHttpContext({ 'x-admin-api-key': 'bad-key' });
      expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    });

    it('allows valid admin JWT', () => {
      const token = signJwt({
        sub: 'admin-1',
        exp: futureExp,
        'https://hasura.io/jwt/claims': { 'x-hasura-default-role': 'admin' },
      });
      const { context } = makeHttpContext({ authorization: `Bearer ${token}` });
      expect(guard.canActivate(context)).toBe(true);
    });

    it('rejects valid non-admin partner JWT with 403 Forbidden', () => {
      const token = signJwt({
        sub: 'partner-1',
        exp: futureExp,
        'https://hasura.io/jwt/claims': {
          'x-hasura-default-role': 'shop_partner',
        },
      });
      const { context } = makeHttpContext({ authorization: `Bearer ${token}` });
      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('rejects unauthenticated requests with 401', () => {
      const { context } = makeHttpContext({});
      expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    });
  });

  describe('Role Escalation, Verification Downgrade & IDOR Protection', () => {
    it('blocks self-assignment of admin role in AdminUsersService.sync', async () => {
      const prismaMock = {
        adminUser: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
      };
      const service = new AdminUsersService(prismaMock as never);

      await expect(
        service.sync('u1', { email: 'a@b.com', role: 'admin' }, 'user'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws ConflictException (409) with user-friendly message on duplicate phone (P2002) in updateProfile', async () => {
      const p2002 = Object.assign(new Error('Unique constraint failed'), {
        code: 'P2002',
        meta: { target: ['phoneNumber'] },
      });
      const prismaMock = {
        adminUser: {
          update: jest.fn().mockRejectedValue(p2002),
        },
      };
      const service = new AdminUsersService(prismaMock as never);

      await expect(
        service.updateProfile('u1', { phoneNumber: '0771234567' }),
      ).rejects.toThrow(ConflictException);
      await expect(
        service.updateProfile('u1', { phoneNumber: '0771234567' }),
      ).rejects.toThrow('This phone number is already in use by another account.');
    });

    it('soft-deletes adminUser and disables Nhost auth.users row in AdminUsersService.deleteProfile', async () => {
      const prismaMock = {
        adminUser: {
          update: jest.fn().mockResolvedValue({ id: 'u-del-1', deletedAt: new Date() }),
        },
        $executeRaw: jest.fn().mockResolvedValue(1),
      };
      const service = new AdminUsersService(prismaMock as never);

      await expect(service.deleteProfile('u-del-1')).resolves.toEqual({
        success: true,
      });
      expect(prismaMock.adminUser.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'u-del-1' },
          data: { deletedAt: expect.any(Date) },
        }),
      );
      expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(2);
    });

    it('blocks sync for a soft-deleted account with ForbiddenException', async () => {
      const prismaMock = {
        adminUser: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'u-soft',
            email: 'soft@example.com',
            role: 'hotel_manager',
            deletedAt: new Date(),
          }),
          update: jest.fn(),
        },
      };
      const service = new AdminUsersService(prismaMock as never);

      await expect(
        service.sync('u-soft', { email: 'soft@example.com', role: 'hotel_manager' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('permanently deletes both adminUser and Nhost auth.users row in permanentlyDeleteProfile', async () => {
      const prismaMock = {
        adminUser: {
          findUnique: jest.fn().mockResolvedValue({ id: 'u-perm-1', deletedAt: new Date() }),
          delete: jest.fn().mockResolvedValue({ id: 'u-perm-1' }),
        },
        $executeRaw: jest.fn().mockResolvedValue(1),
      };
      const service = new AdminUsersService(prismaMock as never);

      await expect(service.permanentlyDeleteProfile('u-perm-1')).resolves.toEqual({
        success: true,
      });
      expect(prismaMock.adminUser.delete).toHaveBeenCalledWith({
        where: { id: 'u-perm-1' },
      });
      expect(prismaMock.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('blocks already-approved partner from self-downgrading via VerificationService.submit', async () => {
      const prismaMock = {
        businessVerification: {
          findUnique: jest.fn().mockResolvedValue({ status: 'approved' }),
        },
      };
      const service = new VerificationService(prismaMock as never);

      await expect(
        service.submit('u1', {
          nicUrl: 'https://example.com/nic.png',
          businessLicenseUrl: 'https://example.com/lic.pdf',
          selfieUrl: 'https://example.com/selfie.jpg',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks cross-tenant read on HotelsService.findOne', async () => {
      const prismaMock = {
        hotel: { findUnique: jest.fn().mockResolvedValue({ id: 'h1', ownerId: 'owner-a' }) },
      };
      const service = new HotelsService(prismaMock as never);

      await expect(service.findOne('h1', 'owner-b', false)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.findOne('h1', 'owner-a', false)).resolves.toEqual({
        id: 'h1',
        ownerId: 'owner-a',
      });
    });

    it('blocks cross-tenant status update on RoomsService.updateStatus', async () => {
      const prismaMock = {
        room: {
          findUnique: jest.fn().mockResolvedValue({ id: 'r1', ownerId: 'owner-a' }),
          update: jest.fn(),
        },
      };
      const service = new RoomsService(prismaMock as never);

      await expect(
        service.updateStatus('r1', 'booked', 'owner-b', false),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks cross-tenant status update on ActivitiesService.updateActivityStatus', async () => {
      const prismaMock = {
        activity: {
          findUnique: jest.fn().mockResolvedValue({ id: 'a1', providerId: 'prov-a' }),
          update: jest.fn(),
        },
      };
      const service = new ActivitiesService(prismaMock as never);

      await expect(
        service.updateActivityStatus('a1', 'inactive', 'prov-b', false),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks cross-tenant booking update AND invalid terminal state transitions in TourGuideService', async () => {
      const prismaMock = {
        tourBooking: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ id: 'b1', guideId: 'guide-a', status: 'cancelled' }),
          update: jest.fn(),
        },
      };
      const service = new TourGuideService(prismaMock as never);

      await expect(
        service.updateBookingStatus('b1', 'confirmed', 'guide-b', false),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.updateBookingStatus('b1', 'completed', 'guide-a', false),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks public inquiry booking of a draft tour package', async () => {
      const prismaMock = {
        tourPackage: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'p1',
            guideId: 'guide-a',
            status: 'draft',
            price: 1000,
            duration: 1,
          }),
        },
      };
      const service = new TourGuideService(prismaMock as never);

      await expect(
        service.createPublicInquiry({
          packageId: 'p1',
          date: '2026-12-01',
          numberOfPeople: 2,
          guestName: 'Jane',
          guestEmail: 'jane@example.com',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
