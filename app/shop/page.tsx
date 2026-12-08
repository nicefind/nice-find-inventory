import Link from "next/link";
import { ArrowRight, ArrowUpRight, MapPin, Package, Search, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { aud } from "@/lib/types";
import {
  availableListings,
  getPublicListings,
  type PublicListing,
} from "@/lib/public-listings";
import { PhotoTile } from "@/components/shop/photo-tile";
import { ProductCard } from "@/components/shop/product-card";

/** ReUI shop-hero, rebuilt with the shadcn/ui we already use: eyebrow,
 *  big headline, dual call-to-action, and a bento of featured product
 *  tiles — no ReUI install, no extra dependency. */
function HeroTile({
  listing,
  large = false,
}: {
  listing: PublicListing;
  large?: boolean;
}) {
  return (
    <Link
      href={`/shop/${listing.slug}`}
      className="group relative block overflow-hidden rounded-2xl ring-1 ring-border focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className={large ? "aspect-[16/10] sm:aspect-[16/9]" : "aspect-[4/3]"}>
        <PhotoTile listing={listing} className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.02]" />
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-4 pt-12 text-white sm:p-5">
        <div className="flex items-center gap-2">
          <Badge className="bg-white text-black hover:bg-white">{listing.category}</Badge>
          {listing.isBundle && <Badge className="bg-primary text-primary-foreground">Bundle</Badge>}
        </div>
        <p className={`mt-2 font-semibold leading-snug ${large ? "text-xl sm:text-2xl" : "text-base"}`}>
          {listing.title}
        </p>
        <p className="mt-1 flex items-center gap-2 text-sm text-white/85">
          <span className="font-bold text-white">{aud(listing.price)} AUD</span>
          <span aria-hidden="true">·</span>
          <span>{listing.tagline}</span>
        </p>
      </div>
    </Link>
  );
}

export default function ShopHome() {
  const all = getPublicListings();
  const available = availableListings();
  const featured = available.slice(0, 3);
  const fresh = available.slice(0, 4);
  const comingSoon = all.filter((l) => l.status === "coming-soon");
  const categories = [...new Set(all.map((l) => l.category))];

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pt-10 pb-12 sm:px-6 sm:pt-16 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <Badge variant="outline" className="text-xs">
              Vintage collectables · Adelaide
            </Badge>
            <h1 className="mt-5 text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl lg:text-6xl">
              The good stuff,
              <br />
              found one piece
              <br />
              <span className="text-primary">at a time.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-muted-foreground">
              Nice Find is a small Adelaide shop for vintage diecast, 80s and
              90s toys, books and cards. Every item is one of one — when
              it&apos;s gone, it&apos;s gone.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/shop/all" className={buttonVariants({ size: "lg" })}>
                Shop all <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/shop/about"
                className={buttonVariants({ size: "lg", variant: "outline" })}
              >
                How buying works
              </Link>
            </div>
            <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
              <MapPin className="size-4" />
              Pickup in Adelaide · postage on request · {available.length} items
              available now
            </p>
          </div>
          {/* Featured bento — large tile + two small tiles */}
          <div className="grid gap-4">
            {featured[0] && <HeroTile listing={featured[0]} large />}
            <div className="grid grid-cols-2 gap-4">
              {featured.slice(1, 3).map((listing) => (
                <HeroTile key={listing.slug} listing={listing} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl font-bold tracking-tight">Shop by category</h2>
          <Link
            href="/shop/all"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            View all
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {categories.map((category) => {
            const count = all.filter((l) => l.category === category).length;
            return (
              <Link
                key={category}
                href={`/shop/all?category=${encodeURIComponent(category)}`}
                className="group"
              >
                <Card className="transition-colors group-hover:border-primary/50">
                  <CardContent className="flex items-center justify-between gap-3 px-5 py-5">
                    <div>
                      <p className="font-semibold">{category}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {count} {count === 1 ? "item" : "items"}
                      </p>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Fresh finds */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Fresh finds</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Newly listed — first in, best dressed.
            </p>
          </div>
          <Link
            href="/shop/all"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Shop all
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {fresh.map((listing) => (
            <ProductCard key={listing.slug} listing={listing} />
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="border-y bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight">How buying works</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: Search,
                title: "1. Find it here",
                body: "Browse the shop. Every listing shows its real price, condition and era — no surprises.",
              },
              {
                icon: ArrowUpRight,
                title: "2. Buy it there",
                body: "Tap “View on eBay” or “View on Marketplace” and finish the purchase on that platform, with its buyer protection.",
              },
              {
                icon: Package,
                title: "3. Pick it up",
                body: "Pickup in Adelaide, or postage on request. One-of-one items are removed the moment they sell.",
              },
            ].map((step) => (
              <Card key={step.title}>
                <CardContent className="px-5 py-5">
                  <step.icon className="size-5 text-primary" />
                  <p className="mt-3 font-semibold">{step.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            Nice Find never takes payment on this site. Sales happen on eBay,
            Facebook Marketplace or Depop — so you always get their buyer
            protection too.
          </p>
        </div>
      </section>

      {/* Coming soon + about strip */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Coming soon</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              In the stockroom now, being photographed and priced.
            </p>
            <ul className="mt-5 space-y-3">
              {comingSoon.map((listing) => (
                <li key={listing.slug}>
                  <Link
                    href={`/shop/${listing.slug}`}
                    className="flex items-center justify-between gap-4 rounded-xl border px-4 py-3 transition-colors hover:border-primary/50"
                  >
                    <span>
                      <span className="block font-medium">{listing.title}</span>
                      <span className="text-sm text-muted-foreground">
                        {listing.era} · {listing.brand}
                      </span>
                    </span>
                    <Badge variant="outline" className="shrink-0">
                      Coming soon
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-primary p-6 text-primary-foreground sm:p-8">
            <h2 className="text-2xl font-bold tracking-tight">
              A shop built on the hunt.
            </h2>
            <p className="mt-3 text-primary-foreground/85">
              Nice Find started with weekend markets, garage sales and
              Marketplace deep-dives around Adelaide — looking for the
              genuinely 80s and 90s, dated, branded and collectable, not
              just the cheap. What&apos;s here is what survived that filter.
            </p>
            <Link
              href="/shop/about"
              className={buttonVariants({ variant: "secondary", className: "mt-6" })}
            >
              More about Nice Find <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
        <p className="mt-10 text-center text-sm text-muted-foreground">
          eBay listings are coming soon — the shop will show Nice Find&apos;s
          live eBay listings here as soon as they&apos;re connected.{" "}
          <Link href="/shop/all" className="font-medium text-primary underline-offset-4 hover:underline">
            Browse what&apos;s listed now
          </Link>
        </p>
      </section>
    </div>
  );
}
