import { ShopGrid } from "@/components/shop/shop-grid";
import { getShopListings } from "@/lib/shop-feed";

/** Rebuild at most every minute, so an item Mitch marks Listed on
 *  eBay/Depop in Workbench appears in the shop shortly after. */
export const revalidate = 60;

/** The shop home page IS the shop: one simple hero, then a single
 *  scrolling feed of everything. No sections, no tiles, no tabs.
 *  The feed is fetched server-side (live Workbench items merged with
 *  the static test/coming-soon entries — see lib/shop-feed.ts). */
export default async function ShopHome() {
  const listings = await getShopListings();
  return (
    <div>
      {/* Hero — left-aligned on phones, centred from sm up */}
      <section className="mx-auto max-w-2xl px-4 pt-10 pb-8 text-left sm:px-6 sm:pt-14 sm:text-center">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">
          Collectable Curios. <span className="text-brand">Carefully curated.</span>
        </h1>
        <p className="mt-4 max-w-lg text-lg text-muted-foreground sm:mx-auto">
          Nice Find is a curated archive of vintage oddities, promotions, and nostalgic icons — sourced with care and ready to ship.
        </p>
      </section>

      {/* The feed — one continuous scroll, no pagination, no tabs */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <ShopGrid listings={listings} />
      </section>
    </div>
  );
}
