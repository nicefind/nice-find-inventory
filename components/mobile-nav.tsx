"use client";

import { Camera, Images, LayoutDashboard, Package, Share2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SidebarTab } from "@/components/app-sidebar";

interface MobileNavProps {
  tab: SidebarTab;
  onNavigate: (tab: SidebarTab) => void;
  /** Unused photos in the library. */
  photoCount: number;
  /** Social posts with status "Ready". */
  readyPosts: number;
}

/**
 * Bottom tab bar for phones — the four tabs stay in thumb reach.
 * Hidden on desktop, where the sidebar is the navigation.
 */
export function MobileNav({ tab, onNavigate, photoCount, readyPosts }: MobileNavProps) {
  const items: { id: SidebarTab; label: string; icon: typeof LayoutDashboard; badge?: number | null }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "shoot", label: "Shoot", icon: Camera },
    { id: "stock", label: "Stock", icon: Package },
    { id: "photos", label: "Photos", icon: Images, badge: photoCount > 0 ? photoCount : null },
    { id: "social", label: "Social", icon: Share2, badge: readyPosts > 0 ? readyPosts : null },
  ];

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden"
    >
      <div className="grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
        {items.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
              className={cn(
                "relative flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <item.icon className="size-5" />
              <span>{item.label}</span>
              {item.badge !== null && item.badge !== undefined && (
                <span className="absolute top-1.5 right-[calc(50%-1.4rem)] flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
