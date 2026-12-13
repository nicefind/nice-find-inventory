"use client";

import Link from "next/link";

/** Shop header: the logo is the home link — no separate Home nav item,
 *  and no About page. */
export function ShopHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/shop" className="flex shrink-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/nice-find-logo.jpg"
            alt="Nice Find logo"
            className="size-9 rounded-full object-cover ring-1 ring-border"
          />
          <span className="text-lg leading-none font-bold tracking-tight">
            nice find
          </span>
        </Link>
        <Link
          href="/shop/find-request"
          className="ml-auto inline-flex min-h-10 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-85"
        >
          Find Request
        </Link>
      </div>
    </header>
  );
}
