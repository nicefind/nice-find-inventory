"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/shop", label: "Home" },
  { href: "/shop/all", label: "Shop all" },
  { href: "/shop/about", label: "About" },
];

export function ShopHeader() {
  const pathname = usePathname();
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
            <span className="block text-[11px] font-medium tracking-wide text-muted-foreground">
              vintage collectables · Adelaide
            </span>
          </span>
        </Link>
        <nav className="ml-auto hidden items-center gap-1 sm:flex" aria-label="Shop">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted",
                pathname === item.href ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:ml-0">
          <Link
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:block"
          >
            Staff sign in
          </Link>
          <ThemeToggle />
        </div>
      </div>
      <nav
        className="flex items-center gap-1 overflow-x-auto border-t px-4 py-1.5 sm:hidden"
        aria-label="Shop (mobile)"
      >
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium",
              pathname === item.href
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
