import Link from "next/link";

export function ShopFooter() {
  return (
    <footer className="border-t bg-muted/40">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-3 sm:px-6 lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nice-find-logo.jpg"
              alt="Nice Find logo"
              className="size-9 rounded-full object-cover ring-1 ring-border"
            />
            <span className="text-lg font-bold tracking-tight">nice find</span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            Vintage collectables, hand-picked in Adelaide. Diecast, 80s and 90s
            toys, books, cards — the good stuff, found one piece at a time.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Shop</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <Link href="/shop/all" className="hover:text-foreground hover:underline">
                Shop all
              </Link>
            </li>
            <li>
              <Link href="/shop/all?category=Diecast" className="hover:text-foreground hover:underline">
                Diecast
              </Link>
            </li>
            <li>
              <Link
                href="/shop/all?category=80s%2F90s%20Toys"
                className="hover:text-foreground hover:underline"
              >
                80s / 90s toys
              </Link>
            </li>
            <li>
              <Link href="/shop/about" className="hover:text-foreground hover:underline">
                How buying works
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Good to know</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>Every item is one of one — when it sells, it&apos;s gone.</li>
            <li>Pickup in Adelaide, or postage on request.</li>
            <li>
              Sales happen on eBay, Facebook Marketplace or Depop. Nice Find
              never takes payment on this site.
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          © 2026 Nice Find · Adelaide, South Australia · Follow @nicefind.curio on Instagram
        </p>
      </div>
    </footer>
  );
}
