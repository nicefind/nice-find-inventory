import {
  BookOpen,
  Car,
  Clapperboard,
  Gamepad2,
  Layers,
  Package,
  Puzzle,
  Shirt,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import type { PublicListing } from "@/lib/public-listings";
import { cn } from "@/lib/utils";

function categoryIcon(category: PublicListing["category"]) {
  switch (category) {
    case "Toys & Figures":
      return Sparkles;
    case "Diecast & Models":
      return Car;
    case "Trading Cards & Discs":
      return Layers;
    case "Books & Comics":
      return BookOpen;
    case "Games & Puzzles":
      return Puzzle;
    case "Film, TV & Music":
      return Clapperboard;
    case "Home & Kitchen":
      return UtensilsCrossed;
    case "Fashion & Accessories":
      return Shirt;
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
      <span className="flex size-14 items-center justify-center rounded-full bg-brand/10 text-brand">
        <Icon className={cn("size-7", iconClassName)} />
      </span>
      <span className="text-xs font-medium tracking-wide uppercase">
        Photo coming soon
      </span>
    </div>
  );
}
