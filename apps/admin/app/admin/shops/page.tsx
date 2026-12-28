import { getAdminShops } from '@/lib/api';
import ShopReview from '@/components/shops/ShopReview';

// Live review queue — always fetch fresh.
export const dynamic = 'force-dynamic';

export default async function ShopsPage() {
  const shops = await getAdminShops();

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Shop Review
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          Review partner shop listings and approve them to go active or mark
          them inactive.
        </p>
      </div>

      <ShopReview
        initialShops={shops ?? []}
        unavailable={shops === null}
      />
    </div>
  );
}
