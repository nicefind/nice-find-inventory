"use client";

import { useMemo, useState } from "react";
import { Search, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  getPublicListings,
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

export function ShopGrid({ initialCategory = "All" }: { initialCategory?: string }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [decade, setDecade] = useState("All");
  const [platform, setPlatform] = useState("All");
  const [availability, setAvailability] = useState<Availability>("all");

  const listings = useMemo(() => getPublicListings(), []);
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

  const clearFilters = () => {
    setQuery("");
    setCategory("All");
    setDecade("All");
    setPlatform("All");
    setAvailability("all");
  };

  return (
    <div>
      {/* Search */}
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

      {/* Filters */}
      <div className="mt-5 space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Category">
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
      </div>

      {/* Results */}
      <div className="mt-8 flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "item" : "items"}
          {hasFilters && " matching"}
        </p>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-16 text-center">
          <SearchX className="size-8 text-muted-foreground" />
          <p className="font-semibold">Nothing matches that search</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Try a different word, or clear the filters to see everything in the
            shop.
          </p>
          <Button variant="outline" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((listing: PublicListing) => (
            <ProductCard key={listing.slug} listing={listing} />
          ))}
        </div>
      )}

      <p className="mt-10 text-center text-sm text-muted-foreground">
        <Badge variant="outline" className="mr-2">
          No checkout here
        </Badge>
        Every item links out to eBay, Facebook Marketplace or Depop — that&apos;s
        where the sale happens.
      </p>
    </div>
  );
}
