"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, SearchX, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  PUBLIC_CATEGORIES,
  PUBLIC_DECADES,
  type PublicListing,
} from "@/lib/public-listings";
import { ProductCard } from "./product-card";
import { cn } from "@/lib/utils";

type Availability = "all" | "available" | "coming-soon" | "sold";

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** The shop feed: one continuous scrolling list. Filters live behind a
 *  single Filter button — nothing filter-related is visible until the
 *  shopper taps it. */
export function ShopGrid({
  listings: initialListings,
}: {
  /** Server-fetched feed (live items + static entries). Falls back to
   *  the static catalogue when rendered without it. */
  listings?: PublicListing[];
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [decade, setDecade] = useState("All");
  const [platform, setPlatform] = useState("All");
  const [availability, setAvailability] = useState<Availability>("all");

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("category");
    if (c && (PUBLIC_CATEGORIES as readonly string[]).includes(c)) {
      setCategory(c);
      setFilterOpen(true);
    }
  }, []);

  const listings = useMemo(() => initialListings ?? [], [initialListings]);
  const categories = useMemo(
    () => ["All", ...PUBLIC_CATEGORIES.filter((c) => listings.some((l) => l.category === c))],
    [listings],
  );
  const decades = useMemo(
    () => ["All", ...PUBLIC_DECADES.filter((d) => listings.some((l) => l.decade === d))],
    [listings],
  );
  const platforms = useMemo(
    () => [
      "All",
      ...[...new Set(listings.map((l) => l.platform).filter(Boolean))] as string[],
    ],
    [listings],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter((l) => {
      if (category !== "All" && l.category !== category) return false;
      if (decade !== "All" && l.decade !== decade) return false;
      if (platform !== "All" && l.platform !== platform) return false;
      if (availability !== "all" && l.status !== availability) return false;
      if (
        q &&
        ![l.title, l.tagline, l.description, l.brand, l.era, l.category]
          .join(" ")
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [listings, query, category, decade, platform, availability]);

  const hasFilters =
    query !== "" || category !== "All" || decade !== "All" || platform !== "All" || availability !== "all";
  const activeCount = [query !== "", category !== "All", decade !== "All", platform !== "All", availability !== "all"].filter(
    Boolean,
  ).length;

  const clearFilters = () => {
    setQuery("");
    setCategory("All");
    setDecade("All");
    setPlatform("All");
    setAvailability("all");
  };

  return (
    <div>
      {/* Mobile: swipeable category tabs, preset to All */}
      <div
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Category"
      >
        {["All", ...PUBLIC_CATEGORIES].map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={category === c}
            onClick={() => setCategory(c)}
            className={cn(
              "min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors",
              category === c
                ? "border-foreground bg-foreground text-background"
                : "text-muted-foreground",
            )}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Count + Filter button (desktop) */}
      <div className="mt-3 flex items-center justify-between gap-4 sm:mt-0">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "item" : "items"}
          {hasFilters && " matching"}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="hidden sm:inline-flex"
          onClick={() => setFilterOpen((v) => !v)}
          aria-expanded={filterOpen}
          aria-controls="shop-filters"
        >
          <SlidersHorizontal className="size-4" />
          Filter
          {activeCount > 0 && (
            <Badge className="ml-1 px-1.5 py-0 text-[11px] leading-4">
              {activeCount}
            </Badge>
          )}
        </Button>
      </div>

      {/* Filter panel — hidden until the Filter button is tapped */}
      {filterOpen && (
        <div id="shop-filters" className="mt-4 space-y-4 rounded-2xl border p-4 sm:p-5">
          <div className="relative max-w-xl">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search diecast, toys, brands…"
              aria-label="Search the shop"
              className="h-11 pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Category">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Category</span>
            {categories.map((c) => (
              <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
                {c}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Era
            </span>
            {decades.map((d) => (
              <Chip key={d} active={decade === d} onClick={() => setDecade(d)}>
                {d}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Buy on
            </span>
            {platforms.map((p) => (
              <Chip key={p} active={platform === p} onClick={() => setPlatform(p)}>
                {p}
              </Chip>
            ))}
            <Separator orientation="vertical" className="mx-1 hidden h-5 sm:block" />
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Status</span>
            {(
              [
                ["all", "Everything"],
                ["available", "Available"],
                ["coming-soon", "Coming soon"],
                ["sold", "Sold"],
              ] as [Availability, string][]
            ).map(([value, label]) => (
              <Chip
                key={value}
                active={availability === value}
                onClick={() => setAvailability(value)}
              >
                {label}
              </Chip>
            ))}
          </div>

          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      )}

      {/* Results — one continuous list, no pagination */}
      {filtered.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
          <SearchX className="size-8 text-muted-foreground" />
          {listings.length === 0 ? (
            <>
              <p className="font-semibold">Nothing listed right now</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                New finds land here as they’re listed. Check back soon.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold">Nothing matches that search</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Try a different word, or clear the filters to see everything
                in the shop.
              </p>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            </>
          )}
        </div>
      ) : (
        <div className={filtered.length <= 4 ? "mx-auto mt-6 grid max-w-3xl grid-cols-1 gap-5 sm:grid-cols-2" : "mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}>
          {filtered.map((listing: PublicListing) => (
            <ProductCard key={listing.slug} listing={listing} />
          ))}
        </div>
      )}

    </div>
  );
}
