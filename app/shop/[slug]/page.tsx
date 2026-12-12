import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Calendar, MapPin, Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { aud } from "@/lib/types";
import { platformCta } from "@/lib/public-listings";
import { getShopListing, getShopListings } from "@/lib/shop-feed";
import { PhotoTile } from "@/components/shop/photo-tile";
import { ProductCard, statusBadge } from "@/components/shop/product-card";

/** Live Workbench items render on demand and refresh within a minute
 *  (same window as the feed). No static placeholder pages. */
export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const listing = await getShopListing(slug);
  if (!listing) return {};
  return {
    title: `${listing.title} — Nice Find`,
    description: listing.tagline || listing.description.slice(0, 155),
  };
}

export default async function ShopItemPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const listing = await getShopListing(slug);
  if (!listing) notFound();

  const related = (await getShopListings())
    .filter((l) => l.slug !== listing.slug && l.category === listing.category)
    .slice(0, 3);
  const sold = listing.status === "sold";
  const comingSoon = listing.status === "coming-soon";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/shop"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to shop
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        {/* Photo */}
        <div className="relative overflow-hidden rounded-2xl ring-1 ring-border">
          <div className="aspect-[4/3]">
            <PhotoTile listing={listing} className="absolute inset-0" iconClassName="size-10" />
          </div>
          <div className="absolute top-3 left-3 flex gap-2">
            {statusBadge(listing)}
            {listing.test && (
              <Badge className="border-amber-500 bg-amber-50 text-amber-800">
                TEST
              </Badge>
            )}
            {listing.isBundle && <Badge variant="secondary">Bundle</Badge>}
          </div>
        </div>

        {/* Buy box */}
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>{listing.category}</span>
            <span aria-hidden="true">·</span>
            <span>{listing.era}</span>
            {listing.brand && (
              <>
                <span aria-hidden="true">·</span>
                <span>{listing.brand}</span>
              </>
            )}
          </div>
          <h1 className="mt-2 text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
            {listing.title}
          </h1>
          <p className="mt-3 text-lg text-muted-foreground">{listing.tagline}</p>
          <p className="mt-6 text-3xl font-bold">
            {aud(listing.price)}
            <span className="ml-1 text-base font-normal text-muted-foreground">AUD</span>
          </p>

          <div className="mt-6">
            {sold ? (
              <div className="rounded-xl border bg-muted/50 px-5 py-4">
                <p className="font-semibold">Sold.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  One of one — it won&apos;t be back.
                </p>
              </div>
            ) : comingSoon ? (
              <div className="rounded-xl border bg-muted/50 px-5 py-4">
                <p className="font-semibold">Coming soon</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Being photographed and priced. Not listed yet.
                </p>
              </div>
            ) : (
              listing.platform &&
              listing.platformUrl && (
                <a
                  href={listing.platformUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    size: "lg",
                    className: "h-12 w-full sm:w-auto sm:px-8",
                  })}
                >
                  {platformCta(listing.platform)}
                  <ArrowUpRight className="size-4" />
                </a>
              )
            )}
            {!sold && !comingSoon && (
              <p className="mt-3 text-sm text-muted-foreground">
                Checkout and buyer protection on {listing.platform}.
              </p>
            )}
          </div>

          <Separator className="my-6" />

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <div>
              <dt className="text-muted-foreground">Condition</dt>
              <dd className="mt-0.5 font-medium">{listing.condition}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Era</dt>
              <dd className="mt-0.5 font-medium">{listing.era}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Category</dt>
              <dd className="mt-0.5 font-medium">{listing.category}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Delivery</dt>
              <dd className="mt-0.5 flex items-center gap-1 font-medium">
                <MapPin className="size-3.5 text-muted-foreground" />
                {listing.pickup}
              </dd>
            </div>
            {listing.listedDate && (
              <div>
                <dt className="text-muted-foreground">Listed</dt>
                <dd className="mt-0.5 flex items-center gap-1 font-medium">
                  <Calendar className="size-3.5 text-muted-foreground" />
                  {new Date(`${listing.listedDate}T00:00:00`).toLocaleDateString("en-AU", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-muted-foreground">Platform</dt>
              <dd className="mt-0.5 flex items-center gap-1 font-medium">
                <Tag className="size-3.5 text-muted-foreground" />
                {listing.platform ?? "Not listed yet"}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Description + details */}
      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight">About this piece</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">{listing.description}</p>
        </div>
        <div>
          <h2 className="text-xl font-bold tracking-tight">What&apos;s included</h2>
          <ul className="mt-3 space-y-2">
            {listing.details.map((detail) => (
              <li key={detail} className="flex gap-2 text-sm text-muted-foreground">
                <span aria-hidden="true" className="text-primary">—</span>
                {detail}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-14">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-bold tracking-tight">More {listing.category.toLowerCase()}</h2>
            <Link
              href="/shop"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Shop all
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <ProductCard key={item.slug} listing={item} />
            ))}
          </div>
        </section>
      )}

      <Card className="mt-14 bg-muted/40">
        <CardContent className="px-5 py-5 text-sm text-muted-foreground sm:px-6">
          Questions about this item? Every listing links out to the platform
          it&apos;s sold on — message the seller there, or find Nice Find on
          Instagram at @nicefind.curio.
        </CardContent>
      </Card>
    </div>
  );
}
