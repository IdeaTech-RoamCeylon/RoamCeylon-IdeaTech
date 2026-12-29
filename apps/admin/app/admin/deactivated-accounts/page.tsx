import { getDeactivatedAccounts } from '@/lib/api';
import DeactivatedAccountsReview from '@/components/users/DeactivatedAccountsReview';

// Live deletion queue — always fetch fresh.
export const dynamic = 'force-dynamic';

export default async function DeactivatedAccountsPage() {
  const accounts = await getDeactivatedAccounts();

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Deactivated Accounts
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          Review soft-deleted partner accounts, see how many days have passed
          since deactivation, and restore or permanently delete them.
        </p>
      </div>

      <DeactivatedAccountsReview
        initialAccounts={accounts ?? []}
        unavailable={accounts === null}
      />
    </div>
  );
}
