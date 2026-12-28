'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Store,
  MapPin,
  Globe,
  RotateCcw,
} from 'lucide-react';
import {
  updateShopStatus,
  type AdminShop,
  type ShopStatus,
} from '@/lib/api';

const STATUS_STYLES: Record<
  ShopStatus,
  { label: string; badge: string; icon: typeof Clock }
> = {
  under_review: {
    label: 'Under Review',
    badge:
      'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    icon: Clock,
  },
  active: {
    label: 'Active',
    badge:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  inactive: {
    label: 'Inactive',
    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
    icon: XCircle,
  },
};

const FILTERS: { key: 'all' | ShopStatus; label: string }[] = [
  { key: 'under_review', label: 'Under Review' },
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
  { key: 'all', label: 'All' },
];

export default function ShopReview({
  initialShops,
  unavailable,
}: {
  initialShops: AdminShop[];
  unavailable: boolean;
}) {
  const [shops, setShops] = useState<AdminShop[]>(initialShops);
  const [filter, setFilter] = useState<'all' | ShopStatus>('under_review');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      filter === 'all' ? shops : shops.filter((s) => s.status === filter),
    [shops, filter],
  );

  const counts = useMemo(() => {
    const c = {
      under_review: 0,
      active: 0,
      inactive: 0,
      all: shops.length,
    };
    for (const s of shops) {
      if (s.status in c) c[s.status]++;
    }
    return c;
  }, [shops]);

  const handleStatusChange = async (shopId: string, status: ShopStatus) => {
    setBusyId(shopId);
    const ok = await updateShopStatus(shopId, status);
    if (ok) {
      setShops((prev) =>
        prev.map((s) =>
          s.id === shopId
            ? { ...s, status, updatedAt: new Date().toISOString() }
            : s,
        ),
      );
    } else {
      alert('Failed to update shop status. Please try again.');
    }
    setBusyId(null);
  };

  if (unavailable) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-10 text-center">
        <Store className="w-8 h-8 mx-auto text-zinc-400 mb-3" />
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Shop service unavailable
        </p>
        <p className="text-xs text-zinc-500 mt-1">
          Could not reach the admin backend. Check that it is running and that
          NEXT_PUBLIC_ADMIN_API_URL is configured.
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors border ${
              filter === f.key
                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900 dark:border-white'
                : 'bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
            }`}
          >
            {f.label}
            <span className="ml-1.5 text-xs opacity-70">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-12 text-center">
          <p className="text-sm text-zinc-500">
            No {filter === 'all' ? '' : filter.replace('_', ' ')} shops.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((shop) => {
            const st = STATUS_STYLES[shop.status] ?? STATUS_STYLES.under_review;
            const StatusIcon = st.icon;
            const busy = busyId === shop.id;

            return (
              <div
                key={shop.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row gap-4">
                  {/* Cover image */}
                  <div className="w-full sm:w-44 h-28 shrink-0 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center">
                    {shop.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={shop.coverImageUrl}
                        alt={shop.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Store className="w-7 h-7 text-zinc-400" />
                    )}
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                          {shop.name || 'Unnamed shop'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          {shop.category && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400">
                              {shop.category}
                            </span>
                          )}
                          {shop.location && (
                            <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                              <MapPin className="w-3.5 h-3.5" />
                              {shop.location}
                            </span>
                          )}
                          {shop.createdAt && (
                            <span className="text-[11px] text-zinc-400">
                              Added{' '}
                              {new Date(shop.createdAt).toLocaleDateString(
                                undefined,
                                {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                },
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium shrink-0 ${st.badge}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        {st.label}
                      </span>
                    </div>

                    {shop.description && (
                      <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-2 mb-3">
                        {shop.description}
                      </p>
                    )}

                    {/* Links */}
                    {shop.website && (
                      <div className="mb-3">
                        <a
                          href={
                            shop.website.startsWith('http')
                              ? shop.website
                              : `https://${shop.website}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-teal-600 dark:text-teal-400 hover:underline"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          {shop.website}
                        </a>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 mt-2">
                      {shop.status !== 'under_review' && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            handleStatusChange(shop.id, 'under_review')
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Move to Review
                        </button>
                      )}
                      {shop.status !== 'inactive' && (
                        <button
                          disabled={busy}
                          onClick={() => handleStatusChange(shop.id, 'inactive')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium border border-zinc-200 dark:border-zinc-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 disabled:opacity-50 transition-colors"
                        >
                          <XCircle className="w-4 h-4" />
                          Set Inactive
                        </button>
                      )}
                      {shop.status !== 'active' && (
                        <button
                          disabled={busy}
                          onClick={() => handleStatusChange(shop.id, 'active')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Approve
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
