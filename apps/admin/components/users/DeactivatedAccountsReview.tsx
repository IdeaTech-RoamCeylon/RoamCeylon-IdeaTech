'use client';

import { useState } from 'react';
import { Trash2, RotateCcw, Clock, UserX, Phone, Mail } from 'lucide-react';
import {
  permanentlyDeleteAccount,
  restoreDeactivatedAccount,
  type DeactivatedAccount,
} from '@/lib/api';

function getDaysBadge(days: number) {
  if (days >= 30) {
    return {
      text: `${days} days ago`,
      cls: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
    };
  }
  if (days >= 14) {
    return {
      text: `${days} days ago`,
      cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    };
  }
  return {
    text:
      days === 0
        ? 'Today (0 days)'
        : days === 1
          ? '1 day ago'
          : `${days} days ago`,
    cls: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  };
}

export default function DeactivatedAccountsReview({
  initialAccounts,
  unavailable,
}: {
  initialAccounts: DeactivatedAccount[];
  unavailable: boolean;
}) {
  const [accounts, setAccounts] =
    useState<DeactivatedAccount[]>(initialAccounts);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleRestore = async (account: DeactivatedAccount) => {
    const label = account.name?.trim() || account.email || account.userId;
    if (
      !window.confirm(
        `Restore account "${label}"? They will be able to sign in again.`,
      )
    ) {
      return;
    }

    setBusyId(account.userId);
    const ok = await restoreDeactivatedAccount(account.userId);
    if (ok) {
      setAccounts((prev) => prev.filter((a) => a.userId !== account.userId));
    } else {
      alert('Failed to restore account. Please try again.');
    }
    setBusyId(null);
  };

  const handlePermanentDelete = async (account: DeactivatedAccount) => {
    const label = account.name?.trim() || account.email || account.userId;
    if (
      !window.confirm(
        `Permanently delete "${label}"? This removes the account from both the database and Nhost Auth and CANNOT be undone.`,
      )
    ) {
      return;
    }

    setBusyId(account.userId);
    const ok = await permanentlyDeleteAccount(account.userId);
    if (ok) {
      setAccounts((prev) => prev.filter((a) => a.userId !== account.userId));
    } else {
      alert('Failed to permanently delete account. Please try again.');
    }
    setBusyId(null);
  };

  if (unavailable) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-10 text-center">
        <UserX className="w-8 h-8 mx-auto text-zinc-400 mb-3" />
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Deactivated accounts service unavailable
        </p>
        <p className="text-xs text-zinc-500 mt-1">
          Could not reach the admin backend. Check that it is running and that
          NEXT_PUBLIC_ADMIN_API_URL and ADMIN_API_KEY are configured.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300">
          <UserX className="w-4 h-4" />
          {accounts.length} soft-deleted{' '}
          {accounts.length === 1 ? 'account' : 'accounts'}
        </span>
      </div>

      {accounts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-12 text-center">
          <p className="text-sm text-zinc-500">
            No deactivated accounts waiting for deletion.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {accounts.map((account) => {
            const badge = getDaysBadge(account.daysSinceDeleted);
            const busy = busyId === account.userId;
            return (
              <div
                key={account.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                        {account.name?.trim() ||
                          account.email ||
                          'Unknown user'}
                      </p>
                      {account.role && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400">
                          {account.role}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-zinc-500">
                      {account.email && (
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Mail className="w-3.5 h-3.5 shrink-0" />
                          {account.email}
                        </span>
                      )}
                      {account.phoneNumber && (
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          {account.phoneNumber}
                        </span>
                      )}
                    </div>

                    {account.deletedAt && (
                      <p className="text-xs text-zinc-400 mt-2">
                        Deactivated on{' '}
                        {new Date(account.deletedAt).toLocaleDateString(
                          undefined,
                          {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          },
                        )}
                      </p>
                    )}
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium shrink-0 self-start ${badge.cls}`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {badge.text}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  <button
                    disabled={busy}
                    onClick={() => handleRestore(account)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium border border-zinc-200 dark:border-zinc-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 disabled:opacity-50 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Restore
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handlePermanentDelete(account)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Permanently Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
