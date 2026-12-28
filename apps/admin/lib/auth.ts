import type { NextResponse } from 'next/server';

// ─── Cookie Names ─────────────────────────────────────────────────────────────
export const ACCESS_TOKEN_COOKIE = 'rc_admin_access_token';
export const REFRESH_TOKEN_COOKIE = 'rc_admin_refresh_token';
export const PROFILE_COOKIE = 'rc_admin_profile';
export const REMEMBER_COOKIE = 'rc_admin_remember';

export const DEFAULT_ADMIN_HOME = '/admin/analytics';
const REFRESH_TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const DEFAULT_ACCESS_TOKEN_MAX_AGE_SECONDS = 60 * 15; // 15 minutes

const ADMIN_ROLES = new Set(['admin', 'super_admin']);

const HMAC_HASH_BY_ALG: Record<string, 'SHA-256' | 'SHA-384' | 'SHA-512'> = {
  HS256: 'SHA-256',
  HS384: 'SHA-384',
  HS512: 'SHA-512',
};

// ─── Types ────────────────────────────────────────────────────────────────────
export interface AdminSession {
  userId: string;
  role: 'admin' | 'super_admin';
  defaultRole: string;
  allowedRoles: string[];
  exp: number;
  email: string | null;
  name: string | null;
}

export interface NhostSessionUser {
  id: string;
  email?: string | null;
  displayName?: string | null;
  defaultRole?: string | null;
  roles?: string[];
  metadata?: Record<string, unknown> | null;
}

export interface NhostSession {
  accessToken: string;
  accessTokenExpiresIn?: number;
  refreshToken?: string;
  user?: NhostSessionUser;
}

interface JwtHeader {
  alg?: string;
  typ?: string;
}

interface JwtPayload {
  sub?: string;
  role?: string;
  email?: string;
  exp?: number;
  nbf?: number;
  iat?: number;
  'https://hasura.io/jwt/claims'?: {
    'x-hasura-user-id'?: string;
    'x-hasura-default-role'?: string;
    'x-hasura-allowed-roles'?: string[];
  };
}

// ─── Environment Helpers ──────────────────────────────────────────────────────
export function getNhostAuthBaseUrl(): string {
  const explicit = process.env.NHOST_AUTH_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }

  const subdomain = process.env.NHOST_SUBDOMAIN?.trim();
  const region = process.env.NHOST_REGION?.trim();
  if (!subdomain || !region) {
    throw new Error('NHOST_SUBDOMAIN and NHOST_REGION are not configured');
  }

  return `https://${subdomain}.auth.${region}.nhost.run/v1`;
}

function parseJwtSecret(): { alg: string; key: string } {
  const rawSecret = process.env.NHOST_JWT_SECRET?.trim();
  if (!rawSecret) {
    throw new Error('NHOST_JWT_SECRET is not configured');
  }

  if (rawSecret.startsWith('{')) {
    const parsed = JSON.parse(rawSecret) as { type?: string; key?: string };
    const alg = (parsed.type || 'HS256').toUpperCase();
    if (!parsed.key || !HMAC_HASH_BY_ALG[alg]) {
      throw new Error('Unsupported or incomplete NHOST_JWT_SECRET configuration');
    }
    return { alg, key: parsed.key };
  }

  return { alg: 'HS256', key: rawSecret };
}

// ─── Base64URL Helpers (Edge + Node safe) ────────────────────────────────────
function base64UrlToBytes(segment: string): Uint8Array<ArrayBuffer> {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const bytes = base64UrlToBytes(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

// ─── Role & Redirect Helpers ──────────────────────────────────────────────────
function resolveAdminRole(
  defaultRole: string,
  allowedRoles: string[],
): 'admin' | 'super_admin' | null {
  if (defaultRole === 'super_admin') return 'super_admin';
  if (defaultRole === 'admin') return 'admin';
  if (allowedRoles.includes('super_admin')) return 'super_admin';
  if (allowedRoles.includes('admin')) return 'admin';
  return null;
}

export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_ADMIN_HOME;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/admin') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\')
  ) {
    return DEFAULT_ADMIN_HOME;
  }
  return trimmed;
}

// ─── Profile Display Cookie Helpers (UI metadata only, never trusted for auth)
export function serializeProfileCookie(profile: {
  email?: string | null;
  name?: string | null;
}): string {
  return JSON.stringify({
    email: profile.email ?? null,
    name: profile.name ?? null,
  });
}

export function parseProfileCookie(
  raw: string | undefined,
): { email: string | null; name: string | null } {
  if (!raw) return { email: null, name: null };
  try {
    const parsed = JSON.parse(raw) as { email?: unknown; name?: unknown };
    return {
      email: typeof parsed.email === 'string' ? parsed.email : null,
      name: typeof parsed.name === 'string' ? parsed.name : null,
    };
  } catch {
    return { email: null, name: null };
  }
}

// ─── JWT Verification (Web Crypto — works in Node.js and Edge) ───────────────
export async function verifyAdminToken(
  token: string | undefined | null,
  profileHint?: { email: string | null; name: string | null },
): Promise<AdminSession | null> {
  if (!token || typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) return null;

  const [headerB64, payloadB64, signatureB64] = parts;

  let secretConfig: { alg: string; key: string };
  try {
    secretConfig = parseJwtSecret();
  } catch {
    return null;
  }

  let header: JwtHeader;
  let payload: JwtPayload;
  try {
    header = decodeBase64UrlJson<JwtHeader>(headerB64);
    payload = decodeBase64UrlJson<JwtPayload>(payloadB64);
  } catch {
    return null;
  }

  // Prevent algorithm-switching and "alg: none" attacks
  if (!header.alg || header.alg.toUpperCase() !== secretConfig.alg) {
    return null;
  }

  const hashName = HMAC_HASH_BY_ALG[secretConfig.alg];
  if (!hashName) return null;

  try {
    const encoder = new TextEncoder();
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secretConfig.key),
      { name: 'HMAC', hash: hashName },
      false,
      ['verify'],
    );
    const sigBytes = base64UrlToBytes(signatureB64);
    const dataBytes = encoder.encode(`${headerB64}.${payloadB64}`);
    const valid = await crypto.subtle.verify(
      'HMAC',
      cryptoKey,
      sigBytes,
      dataBytes,
    );
    if (!valid) return null;
  } catch {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return null;
  }
  if (payload.exp <= nowSec) {
    return null;
  }
  if (payload.nbf !== undefined) {
    if (typeof payload.nbf !== 'number' || payload.nbf > nowSec) {
      return null;
    }
  }

  const hasuraClaims = payload['https://hasura.io/jwt/claims'];
  const userId = hasuraClaims?.['x-hasura-user-id'] || payload.sub;
  const defaultRole =
    hasuraClaims?.['x-hasura-default-role'] ?? payload.role ?? '';
  const allowedRoles = Array.isArray(hasuraClaims?.['x-hasura-allowed-roles'])
    ? hasuraClaims['x-hasura-allowed-roles'].filter(
        (r): r is string => typeof r === 'string',
      )
    : [];

  if (!userId || typeof userId !== 'string') {
    return null;
  }

  const adminRole = resolveAdminRole(defaultRole, allowedRoles);
  if (!adminRole || !ADMIN_ROLES.has(adminRole)) {
    return null;
  }

  return {
    userId,
    role: adminRole,
    defaultRole,
    allowedRoles,
    exp: payload.exp,
    email:
      (typeof payload.email === 'string' ? payload.email : null) ??
      profileHint?.email ??
      null,
    name: profileHint?.name ?? null,
  };
}

// ─── Cookie Helpers ───────────────────────────────────────────────────────────
function getBaseCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}

export function setSessionCookies(
  response: NextResponse,
  session: NhostSession,
  rememberMe: boolean,
): void {
  const base = getBaseCookieOptions();
  const accessMaxAge =
    typeof session.accessTokenExpiresIn === 'number' &&
    Number.isFinite(session.accessTokenExpiresIn) &&
    session.accessTokenExpiresIn > 0
      ? Math.floor(session.accessTokenExpiresIn)
      : DEFAULT_ACCESS_TOKEN_MAX_AGE_SECONDS;

  response.cookies.set(ACCESS_TOKEN_COOKIE, session.accessToken, {
    ...base,
    maxAge: accessMaxAge,
  });

  if (session.refreshToken) {
    response.cookies.set(REFRESH_TOKEN_COOKIE, session.refreshToken, {
      ...base,
      ...(rememberMe ? { maxAge: REFRESH_TOKEN_MAX_AGE_SECONDS } : {}),
    });
  }

  if (session.user) {
    response.cookies.set(
      PROFILE_COOKIE,
      serializeProfileCookie({
        email: session.user.email ?? null,
        name: session.user.displayName ?? null,
      }),
      {
        ...base,
        ...(rememberMe ? { maxAge: REFRESH_TOKEN_MAX_AGE_SECONDS } : {}),
      },
    );
  }

  if (rememberMe) {
    response.cookies.set(REMEMBER_COOKIE, '1', {
      ...base,
      maxAge: REFRESH_TOKEN_MAX_AGE_SECONDS,
    });
  } else {
    response.cookies.delete(REMEMBER_COOKIE);
  }
}

export function clearSessionCookies(response: NextResponse): void {
  const base = getBaseCookieOptions();
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', { ...base, maxAge: 0 });
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', { ...base, maxAge: 0 });
  response.cookies.set(PROFILE_COOKIE, '', { ...base, maxAge: 0 });
  response.cookies.set(REMEMBER_COOKIE, '', { ...base, maxAge: 0 });
}

// ─── Nhost Auth v1 Calls ──────────────────────────────────────────────────────
export interface NhostAuthResult {
  ok: boolean;
  status: number;
  session?: NhostSession;
  error?: string;
  message?: string;
}

function extractSession(body: unknown): NhostSession | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const record = body as { session?: unknown; accessToken?: unknown };
  const candidate =
    record.session && typeof record.session === 'object'
      ? (record.session as NhostSession)
      : typeof record.accessToken === 'string'
        ? (record as NhostSession)
        : undefined;

  if (!candidate?.accessToken || typeof candidate.accessToken !== 'string') {
    return undefined;
  }
  return candidate;
}

function extractError(body: unknown): { error?: string; message?: string } {
  if (!body || typeof body !== 'object') return {};
  const record = body as { error?: unknown; message?: unknown };
  const error = typeof record.error === 'string' ? record.error : undefined;
  const message =
    typeof record.message === 'string' ? record.message : undefined;
  return { error, message };
}

export async function signInWithNhost(
  email: string,
  password: string,
): Promise<NhostAuthResult> {
  const authBase = getNhostAuthBaseUrl();
  const res = await fetch(`${authBase}/signin/email-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { error, message } = extractError(body);
    return { ok: false, status: res.status, error, message };
  }

  const session = extractSession(body);
  if (!session) {
    return {
      ok: false,
      status: 502,
      message: 'Nhost did not return a valid session.',
    };
  }

  return { ok: true, status: res.status, session };
}

export async function refreshNhostSession(
  refreshToken: string,
): Promise<NhostSession | null> {
  try {
    const authBase = getNhostAuthBaseUrl();
    const res = await fetch(`${authBase}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const body = await res.json().catch(() => ({}));
    return extractSession(body) ?? null;
  } catch {
    return null;
  }
}

export async function signOutFromNhost(
  refreshToken: string | undefined,
): Promise<void> {
  if (!refreshToken) return;
  try {
    const authBase = getNhostAuthBaseUrl();
    await fetch(`${authBase}/signout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken, all: false }),
      cache: 'no-store',
    });
  } catch {
    // Best-effort revocation; cookies are cleared regardless.
  }
}
