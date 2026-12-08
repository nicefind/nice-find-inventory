import { ShopGrid } from "@/components/shop/shop-grid";

export default async function ShopAllPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  // Read the ?category= link param on the server and hand it to the grid
  // as a plain prop. That keeps the whole grid server-rendered (real
  // product content in the HTML, not a "Loading…" shell that only fills
  // in after hydration) — a useSearchParams() call inside the grid would
  // have forced the Suspense fallback instead.
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Shop all</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Everything Nice Find has for sale right now, plus what&apos;s coming
        soon. Every item is one of one — when it sells, it&apos;s gone.
      </p>
      <div className="mt-8">
        <ShopGrid initialCategory={sp.category || "All"} />
      </div>
    </div>
  );
}
