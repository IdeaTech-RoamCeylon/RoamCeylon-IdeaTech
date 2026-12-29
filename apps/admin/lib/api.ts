// apps/admin/lib/api.ts

// ─── Engagement Event Types (ML Training Signals) ─────────────────────────────
export type EngagementEventType =
  | 'trip_clicked'
  | 'destination_viewed'
  | 'planner_edit'
  | 'trip_accepted'
  | 'trip_rejected'
  | 'recommendation_ignored'
  | 'recommendation_saved'
  | 'recommendation_disliked';

export interface EngagementEventCount {
  eventType: EngagementEventType;
  count: number;
}

export interface EngagementStatsResponse {
  totalEvents: number;
  breakdown: EngagementEventCount[];
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3001';

export interface PlannerDailyMetric {
  eventType: string;
  count: number;
}

export interface PlannerDailyStatsResponse {
  date: string;
  totalEvents: number;
  avgResponseTimeMs: number;
  recentResponseTimes: number[];
  last7Days: {
    date: string;
    count: number;
  }[];
  breakdown: PlannerDailyMetric[];
}

export interface FeedbackRateMetric {
  submissionRate: number;
  positiveFeedbackPercentage: number;
  ratingDistribution: {
    rating: number;
    count: number;
  }[];
  last7Days: {
    date: string;
    count: number;
  }[];
}

export interface SystemErrorMetric {
  errorCount: number;
  totalRequests: number;
  errorRate: string | number;
}

export async function getPlannerDailyStats(): Promise<PlannerDailyStatsResponse | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/analytics/planner/daily`, { next: { revalidate: 60 } });
    if (!res.ok) throw new Error('Failed to fetch planner stats');
    const json = await res.json();
    return json.data;
  } catch {
    return null;
  }
}

export async function getFeedbackRate(): Promise<FeedbackRateMetric | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/analytics/feedback/rate`, { next: { revalidate: 60 } });
    if (!res.ok) throw new Error('Failed to fetch feedback rate');
    const json = await res.json();
    return json.data;
  } catch {
    return null;
  }
}

export async function getSystemErrors(): Promise<SystemErrorMetric | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/analytics/system/errors`, { next: { revalidate: 60 } });
    if (!res.ok) throw new Error('Failed to fetch system errors');
    const json = await res.json();
    return json.data;
  } catch {
    return null;
  }
}

/**
 * Fire-and-forget engagement event tracker.
 * Safe to call from client components — never throws, never blocks.
 */
export function trackEngagementEvent(
  event: EngagementEventType,
  payload: Record<string, unknown> = {},
): void {
  const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:3001';
  // Intentionally NOT awaited
  fetch(`${API_BASE}/analytics/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, timestamp: Date.now(), ...payload }),
    keepalive: true,
  }).catch(() => {
    // Silently swallow — tracking must never surface errors to users
  });
}

/**
 * Fetches aggregate engagement event counts for the dashboard.
 * Returns null on any failure (graceful degradation).
 */
export async function getEngagementStats(): Promise<EngagementStatsResponse | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/analytics/events/summary`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) throw new Error('Failed to fetch engagement stats');
    const json = await res.json();
    return json.data;
  } catch {
    return null;
  }
}

// ─── Personalized Recommendations ────────────────────────────────────────────
export interface RecommendationItem {
  id: string;
  title: string;
  description: string;
  /** Combined/final ML confidence score 0–1 (used for the public progress bar) */
  score?: number;
  /** Display badge, e.g. "Trending", "Personalized", "Popular" */
  tag?: string;
  destinationId?: string;
  /**
   * Which engine produced this recommendation.
   * 'ml'         → pure ML model output
   * 'rule_based' → business logic / heuristic engine
   * 'hybrid'     → blended ML + rule-based
   */
  source?: 'ml' | 'rule_based' | 'hybrid';

  // ─── Debug-only scoring fields ────────────────────────────────────────────
  /** Raw ML model output score 0–1 (only present when backend sends debug data) */
  mlScore?: number;
  /** Rule-based heuristic score 0–1 (business logic layer) */
  ruleBasedScore?: number;
  /** Final position in the ranked results list (1-indexed) */
  rankPosition?: number;
}

export interface PersonalizedRecommendationsResponse {
  userId?: string;
  generatedAt: string;
  items: RecommendationItem[];
  /** true when the model is live; false means mock/fallback data */
  isMock: boolean;
}

/**
 * Fetches personalized recommendations from the ML service.
 * Currently returns mock data while the model is being trained.
 * Returns null on any network/server failure.
 */
export async function getPersonalizedRecommendations(options?: { signal?: AbortSignal }): Promise<PersonalizedRecommendationsResponse | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/recommendations/personalized`, {
      next: { revalidate: 120 },
      signal: options?.signal,
    });
    if (!res.ok) throw new Error('Failed to fetch recommendations');
    const json = await res.json();

    // Backend returns: { user_id, recommendations: [{ destination_id, final_score, ml_score, rule_score, source, reason }] }
    // Map to the RecommendationItem shape the UI expects
    const recs: Array<{
      destination_id: string;
      final_score: number;
      ml_score: number;
      rule_score: number;
      source: string;
      reason: string;
    }> = json.recommendations ?? [];

    return {
      userId: json.user_id,
      generatedAt: new Date().toISOString(),
      isMock: true, // backend currently uses mock rule-based data
      items: recs.map((r, i) => ({
        id: r.destination_id,
        title: r.destination_id
          .replace(/_/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase()),
        description: r.reason,
        score: r.final_score,
        mlScore: r.ml_score,
        ruleBasedScore: r.rule_score,
        rankPosition: i + 1,
        source:
          r.source === 'hybrid'
            ? 'hybrid'
            : r.source === 'rule-based'
              ? 'rule_based'
              : 'ml',
      })),
    };
  } catch {
    return null;
  }
}

// ─── Business Verification (RoamCeylon Admin backend) ────────────────────────
// The verification API lives on the admin backend (RoamCeylonAdmin/backend),
// which is separate from the analytics backend above. Configure its base URL
// via NEXT_PUBLIC_ADMIN_API_URL.
const ADMIN_API_BASE_URL =
  process.env.NEXT_PUBLIC_ADMIN_API_URL || 'http://127.0.0.1:3001';

export type VerificationStatus = 'pending' | 'approved' | 'rejected';

export interface VerificationRequest {
  id: string;
  userId: string;
  nicUrl: string | null;
  businessLicenseUrl: string | null;
  selfieUrl: string | null;
  status: VerificationStatus;
  reviewNotes: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string | null;
    role: string;
  } | null;
}

/** Fetch verification submissions (optionally filtered by status). Server-side only. */
export async function getVerificationRequests(
  status?: string,
): Promise<VerificationRequest[] | null> {
  try {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    const adminKey =
      process.env.ADMIN_API_KEY || process.env.NHOST_ADMIN_SECRET || '';
    const res = await fetch(`${ADMIN_API_BASE_URL}/verification${qs}`, {
      headers: adminKey ? { 'x-admin-api-key': adminKey } : undefined,
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('Failed to fetch verification requests');
    const json = await res.json();
    return json.data;
  } catch {
    return null;
  }
}

/** Approve a submission via the server-side proxy route. Returns true on success. */
export async function approveVerification(userId: string): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/verification/${encodeURIComponent(userId)}/approve`,
      { method: 'PATCH' },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Reject a submission via the server-side proxy route. Returns true on success. */
export async function rejectVerification(
  userId: string,
  reason?: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/verification/${encodeURIComponent(userId)}/reject`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

// ─── Shop Review / Approval (RoamCeylon Admin backend) ───────────────────────
export type ShopStatus = 'active' | 'under_review' | 'inactive';

export interface AdminShop {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  description: string;
  location: string;
  coverImageUrl: string;
  status: ShopStatus;
  hoursEnabled: boolean;
  hoursText: string;
  website: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  createdAt: string;
  updatedAt: string;
}

/** Fetch all shops (optionally filtered by status). Server-side or client-side. */
export async function getAdminShops(
  status?: ShopStatus,
): Promise<AdminShop[] | null> {
  try {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`${ADMIN_API_BASE_URL}/shops${qs}`, {
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('Failed to fetch shops');
    const json = await res.json();
    return Array.isArray(json) ? json : (json.data ?? []);
  } catch {
    return null;
  }
}

/** Update a shop's status via the server-side proxy route. Returns true on success. */
export async function updateShopStatus(
  shopId: string,
  status: ShopStatus,
): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/shops/${encodeURIComponent(shopId)}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

// ─── Deactivated Accounts (Soft Delete Management) ───────────────────────────
export interface DeactivatedAccount {
  id: string;
  userId: string;
  name: string | null;
  email: string | null;
  phoneNumber: string | null;
  role: string;
  deletedAt: string | null;
  daysSinceDeleted: number;
  createdAt: string;
}

/** Fetch soft-deleted partner accounts. Server-side only. */
export async function getDeactivatedAccounts(): Promise<
  DeactivatedAccount[] | null
> {
  try {
    const adminKey =
      process.env.ADMIN_API_KEY || process.env.NHOST_ADMIN_SECRET || '';
    const res = await fetch(`${ADMIN_API_BASE_URL}/admin-users/deactivated`, {
      headers: adminKey ? { 'x-admin-api-key': adminKey } : undefined,
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('Failed to fetch deactivated accounts');
    const json = await res.json();
    return json.data;
  } catch {
    return null;
  }
}

/** Permanently delete a deactivated account via the server-side proxy route. */
export async function permanentlyDeleteAccount(
  userId: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/admin-users/${encodeURIComponent(userId)}/permanent`,
      { method: 'DELETE' },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Restore a soft-deleted account via the server-side proxy route. */
export async function restoreDeactivatedAccount(
  userId: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/admin-users/${encodeURIComponent(userId)}/restore`,
      { method: 'POST' },
    );
    return res.ok;
  } catch {
    return false;
  }
}
