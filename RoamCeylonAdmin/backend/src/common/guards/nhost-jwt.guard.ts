import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { Request } from 'express';

export interface AuthenticatedUser {
  userId: string;
  role: string;
}

interface JwtHeader {
  alg?: string;
  typ?: string;
}

interface JwtPayload {
  sub?: string;
  role?: string;
  exp?: number;
  nbf?: number;
  iat?: number;
  'https://hasura.io/jwt/claims'?: {
    'x-hasura-user-id'?: string;
    'x-hasura-default-role'?: string;
    'x-hasura-allowed-roles'?: string[];
  };
}

const HMAC_ALGORITHMS: Record<string, string> = {
  HS256: 'sha256',
  HS384: 'sha384',
  HS512: 'sha512',
};

function parseJwtSecret(): { alg: string; key: string } {
  const rawSecret = process.env.NHOST_JWT_SECRET?.trim();
  if (!rawSecret) {
    throw new Error('NHOST_JWT_SECRET is not configured');
  }

  if (rawSecret.startsWith('{')) {
    const parsed = JSON.parse(rawSecret) as { type?: string; key?: string };
    const alg = (parsed.type || 'HS256').toUpperCase();
    if (!parsed.key || !HMAC_ALGORITHMS[alg]) {
      throw new Error(`Unsupported or incomplete NHOST_JWT_SECRET configuration`);
    }
    return { alg, key: parsed.key };
  }

  return { alg: 'HS256', key: rawSecret };
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

/**
 * Cryptographically verifies an Nhost HS256/HS384/HS512 JWT Bearer token,
 * including algorithm pinning, HMAC signature verification, and `exp`/`nbf` checks.
 */
export function verifyNhostBearerToken(
  authHeader: string | undefined,
): AuthenticatedUser {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedException('Missing or malformed Authorization header');
  }

  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new UnauthorizedException('Invalid token');
  }

  const [headerB64, payloadB64, signatureB64] = parts;

  let secretConfig: { alg: string; key: string };
  try {
    secretConfig = parseJwtSecret();
  } catch (err) {
    throw new UnauthorizedException(
      `Authentication configuration error: ${(err as Error).message}`,
    );
  }

  let header: JwtHeader;
  let payload: JwtPayload;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as JwtHeader;
    payload = JSON.parse(
      base64UrlDecode(payloadB64).toString('utf8'),
    ) as JwtPayload;
  } catch {
    throw new UnauthorizedException('Invalid token');
  }

  // Prevent algorithm-switching and "alg: none" attacks
  if (!header.alg || header.alg.toUpperCase() !== secretConfig.alg) {
    throw new UnauthorizedException('Invalid token algorithm');
  }

  // Verify HMAC signature in constant time
  const hmacAlg = HMAC_ALGORITHMS[secretConfig.alg];
  const expectedSig = createHmac(hmacAlg, secretConfig.key)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  const actualSig = base64UrlDecode(signatureB64);

  if (
    expectedSig.length !== actualSig.length ||
    !timingSafeEqual(expectedSig, actualSig)
  ) {
    throw new UnauthorizedException('Invalid token signature');
  }

  // Verify token expiration & not-before claims
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    throw new UnauthorizedException('Token missing expiration claim');
  }
  if (payload.exp <= nowSec) {
    throw new UnauthorizedException('Token has expired');
  }
  if (payload.nbf !== undefined) {
    if (typeof payload.nbf !== 'number' || payload.nbf > nowSec) {
      throw new UnauthorizedException('Token is not yet valid');
    }
  }

  const hasuraClaims = payload['https://hasura.io/jwt/claims'];
  const userId = hasuraClaims?.['x-hasura-user-id'] || payload.sub;
  const role = hasuraClaims?.['x-hasura-default-role'] ?? payload.role ?? '';

  if (!userId || typeof userId !== 'string') {
    throw new UnauthorizedException('No subject claim in token');
  }

  return { userId, role };
}

/**
 * NhostJwtGuard
 *
 * Cryptographically verifies the Nhost-issued JWT Bearer token on protected routes,
 * enforces signature and expiration checks, and attaches `{ userId, role }` to `req.user`.
 */
@Injectable()
export class NhostJwtGuard implements CanActivate {
  private readonly logger = new Logger(NhostJwtGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const authHeader = req.headers['authorization'];

    try {
      req.user = verifyNhostBearerToken(authHeader);
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        this.logger.warn(`JWT verification failed: ${err.message}`);
        throw err;
      }
      this.logger.warn(`JWT verification failed: ${(err as Error).message}`);
      throw new UnauthorizedException('Invalid token');
    }
  }
}
