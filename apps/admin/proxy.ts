import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  DEFAULT_ADMIN_HOME,
  PROFILE_COOKIE,
  REFRESH_TOKEN_COOKIE,
  REMEMBER_COOKIE,
  clearSessionCookies,
  parseProfileCookie,
  refreshNhostSession,
  setSessionCookies,
  verifyAdminToken,
} from '@/lib/auth';

function isProtectedAdminPage(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

function isProtectedApiRoute(pathname: string): boolean {
  return (
    pathname.startsWith('/api/shops') ||
    pathname.startsWith('/api/verification')
  );
}

/**
 * Replaces or appends a cookie value in the forwarded `Cookie` header so
 * downstream Server Components / Route Handlers see a transparently refreshed
 * access token during the same request.
 */
function buildForwardedHeaders(
  request: NextRequest,
  newAccessToken: string,
  newRefreshToken?: string,
): Headers {
  const headers = new Headers(request.headers);
  const existingCookies = new Map<string, string>();

  for (const cookie of request.cookies.getAll()) {
    existingCookies.set(cookie.name, cookie.value);
  }
  existingCookies.set(ACCESS_TOKEN_COOKIE, newAccessToken);
  if (newRefreshToken) {
    existingCookies.set(REFRESH_TOKEN_COOKIE, newRefreshToken);
  }

  const serialized = Array.from(existingCookies.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
  headers.set('cookie', serialized);
  return headers;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isLoginPage = pathname === '/';
  const isAdminPage = isProtectedAdminPage(pathname);
  const isProtectedApi = isProtectedApiRoute(pathname);

  if (!isLoginPage && !isAdminPage && !isProtectedApi) {
    return NextResponse.next();
  }

  const profileHint = parseProfileCookie(
    request.cookies.get(PROFILE_COOKIE)?.value,
  );
  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const rememberMe = request.cookies.get(REMEMBER_COOKIE)?.value === '1';

  let session = accessToken
    ? await verifyAdminToken(accessToken, profileHint)
    : null;
  let refreshedSession: Awaited<ReturnType<typeof refreshNhostSession>> = null;

  // Attempt transparent refresh if access token is missing/expired.
  if (!session && refreshToken) {
    refreshedSession = await refreshNhostSession(refreshToken);
    if (refreshedSession) {
      session = await verifyAdminToken(refreshedSession.accessToken, {
        email: refreshedSession.user?.email ?? profileHint.email,
        name: refreshedSession.user?.displayName ?? profileHint.name,
      });
      if (!session) {
        refreshedSession = null;
      }
    }
  }

  // Already signed in: send away from the login screen to the dashboard.
  if (isLoginPage) {
    if (session) {
      const response = NextResponse.redirect(
        new URL(DEFAULT_ADMIN_HOME, request.url),
      );
      if (refreshedSession) {
        setSessionCookies(response, refreshedSession, rememberMe);
      }
      return response;
    }
    return NextResponse.next();
  }

  // Unauthenticated or non-admin request.
  if (!session) {
    if (isProtectedApi) {
      const response = NextResponse.json(
        { error: 'Unauthorized: admin session required' },
        { status: 401 },
      );
      if (accessToken || refreshToken) {
        clearSessionCookies(response);
      }
      return response;
    }

    const loginUrl = new URL('/', request.url);
    const nextPath = `${pathname}${search}`;
    if (nextPath.startsWith('/admin')) {
      loginUrl.searchParams.set('next', nextPath);
    }
    const response = NextResponse.redirect(loginUrl);
    if (accessToken || refreshToken) {
      clearSessionCookies(response);
    }
    return response;
  }

  // Authenticated admin request — forward refreshed cookies when applicable.
  if (refreshedSession) {
    const response = NextResponse.next({
      request: {
        headers: buildForwardedHeaders(
          request,
          refreshedSession.accessToken,
          refreshedSession.refreshToken,
        ),
      },
    });
    setSessionCookies(response, refreshedSession, rememberMe);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/admin/:path*', '/api/shops/:path*', '/api/verification/:path*'],
};
