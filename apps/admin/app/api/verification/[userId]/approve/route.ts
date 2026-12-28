import { NextResponse } from 'next/server';
import { requireAdminApiSession } from '@/lib/auth-server';

const ADMIN_API_BASE_URL =
  process.env.NEXT_PUBLIC_ADMIN_API_URL || 'http://127.0.0.1:3002';

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  const auth = await requireAdminApiSession();
  if (auth.response) return auth.response;

  const { userId } = await context.params;
  const adminKey = process.env.ADMIN_API_KEY || process.env.NHOST_ADMIN_SECRET;
  if (!adminKey) {
    return NextResponse.json(
      { error: 'Admin API key is not configured on server' },
      { status: 500 },
    );
  }

  const res = await fetch(
    `${ADMIN_API_BASE_URL}/verification/${encodeURIComponent(userId)}/approve`,
    {
      method: 'PATCH',
      headers: { 'x-admin-api-key': adminKey },
      cache: 'no-store',
    },
  );

  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
