import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { aud } from "@/lib/types";
import { platformCta, type PublicListing } from "@/lib/public-listings";
import { PhotoTile } from "./photo-tile";

export function statusBadge(listing: PublicListing) {
  if (listing.status === "sold") {
    return <Badge variant="secondary">Sold</Badge>;
  }
  if (listing.status === "coming-soon") {
    return <Badge variant="outline">Coming soon</Badge>;
  }
  return null;
}

export function ProductCard({ listing }: { listing: PublicListing }) {
  const sold = listing.status === "sold";
  return (
    <Card
      className={`overflow-hidden py-0 ${sold ? "opacity-70" : ""}`}
    >
      <Link
        href={`/shop/${listing.slug}`}
        className="block focus-visible:outline-2 focus-visible:outline-ring"
        aria-label={listing.title}
      >
        <div className="relative aspect-[4/3] overflow-hidden">
          <PhotoTile listing={listing} className="absolute inset-0" />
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
      </Link>
      <CardContent className="flex flex-1 flex-col gap-2 px-5 pt-4 pb-5">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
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
        <Link href={`/shop/${listing.slug}`} className="hover:underline">
          <h3 className="text-base leading-snug font-semibold">{listing.title}</h3>
        </Link>
        <p className="text-sm text-muted-foreground">{listing.tagline}</p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <p className="text-lg font-bold">
            {aud(listing.price)}
            <span className="ml-1 text-xs font-normal text-muted-foreground">AUD</span>
          </p>
          {sold ? (
            <Badge variant="secondary">Sold</Badge>
          ) : listing.status === "coming-soon" ? (
            <span className="text-xs font-medium text-muted-foreground">Not listed yet</span>
          ) : (
            <Link
              href={`/shop/${listing.slug}`}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              View <ArrowRight className="size-3.5" />
            </Link>
          )}
        </div>
        {listing.status === "available" && listing.platform && listing.platformUrl && (
          <p className="text-xs text-muted-foreground">
            Buy on {listing.platform} —{" "}
            <a
              href={listing.platformUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 font-medium text-primary underline-offset-4 hover:underline"
            >
              {platformCta(listing.platform)}
              <ArrowUpRight className="size-3" />
            </a>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
