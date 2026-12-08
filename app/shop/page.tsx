import { MapPin } from "lucide-react";
import { availableListings } from "@/lib/public-listings";
import { ShopGrid } from "@/components/shop/shop-grid";

/** The shop home page IS the shop: one simple hero, then a single
 *  scrolling feed of everything. No sections, no tiles, no tabs. */
export default function ShopHome() {
  const available = availableListings();

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-2xl px-4 pt-12 pb-10 text-center sm:px-6 sm:pt-16">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">
          The good stuff,
          <br />
          found one piece <span className="text-primary">at a time.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-lg text-muted-foreground">
          Nice Find is a small Adelaide shop for vintage diecast, 80s and
          90s toys, books and cards. Every item is one of one — when
          it&apos;s gone, it&apos;s gone.
        </p>
        <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <MapPin className="size-4" />
          Pickup in Adelaide · postage on request · {available.length} items
          available now
        </p>
      </section>

      {/* The feed — one continuous scroll, no pagination, no tabs */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <ShopGrid />
      </section>
    </div>
  );
}
