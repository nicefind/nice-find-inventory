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
      <CardContent className="flex flex-1 flex-col gap-1 px-5 pt-4 pb-5">
        <Link href={`/shop/${listing.slug}`} className="hover:underline">
          <h3 className="line-clamp-2 min-h-11 text-base leading-snug font-medium">{listing.title}</h3>
        </Link>
        <p className="text-xs text-muted-foreground">
          {[listing.condition, listing.platform ? `on ${listing.platform}` : ""].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <p className="text-lg font-bold">
            {aud(listing.price)}
            <span className="ml-1 text-xs font-normal text-muted-foreground">AUD</span>
          </p>
          {sold ? (
            <Badge variant="secondary">Sold</Badge>
          ) : listing.status === "coming-soon" ? (
            <span className="text-xs font-medium text-muted-foreground">Not listed yet</span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
