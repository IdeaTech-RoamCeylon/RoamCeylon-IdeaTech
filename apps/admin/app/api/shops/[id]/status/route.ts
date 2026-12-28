import { NextResponse } from 'next/server';
import { requireAdminApiSession } from '@/lib/auth-server';

const ADMIN_API_BASE_URL =
  process.env.NEXT_PUBLIC_ADMIN_API_URL || 'http://127.0.0.1:3001';

const ALLOWED_STATUSES = new Set(['active', 'under_review', 'inactive']);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApiSession();
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const adminKey = process.env.ADMIN_API_KEY || process.env.NHOST_ADMIN_SECRET;
  if (!adminKey) {
    return NextResponse.json(
      { error: 'Admin API key is not configured on server' },
      { status: 500 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as { status?: string };
  if (!body.status || !ALLOWED_STATUSES.has(body.status)) {
    return NextResponse.json(
      { error: 'Invalid shop status. Allowed: active, under_review, inactive' },
      { status: 400 },
    );
  }

  const res = await fetch(
    `${ADMIN_API_BASE_URL}/shops/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-api-key': adminKey,
      },
      body: JSON.stringify({ status: body.status }),
      cache: 'no-store',
    },
  );

  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
