import { BookOpen, Car, Gamepad2, Package, Sparkles } from "lucide-react";
import type { PublicListing } from "@/lib/public-listings";
import { cn } from "@/lib/utils";

function categoryIcon(category: PublicListing["category"]) {
  switch (category) {
    case "Diecast":
      return Car;
    case "80s/90s Toys":
      return Gamepad2;
    case "80s/90s Books":
      return BookOpen;
    case "Pokémon Cards":
      return Sparkles;
    default:
      return Package;
  }
}

/**
 * Photo area for a listing. Real photos are not in this repo yet — the
 * live Supabase photo URLs (and later eBay image URLs) flow through
 * `listing.photos`, so when they exist this renders the real photo and
 * nothing else changes. Until then it is an honest, clean placeholder:
 * no fake or generated image, no redrawn item.
 */
export function PhotoTile({
  listing,
  className,
  iconClassName,
}: {
  listing: PublicListing;
  className?: string;
  iconClassName?: string;
}) {
  const Icon = categoryIcon(listing.category);
  const photo = listing.photos[0];
  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt={listing.title}
        className={cn("h-full w-full object-cover", className)}
        loading="lazy"
      />
    );
  }
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 bg-muted/60 text-muted-foreground",
        className,
      )}
      aria-label={`${listing.title} — photo coming soon`}
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className={cn("size-7", iconClassName)} />
      </span>
      <span className="text-xs font-medium tracking-wide uppercase">
        Photo coming soon
      </span>
    </div>
  );
}
