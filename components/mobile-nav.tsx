"use client";

import { Camera, Home, Package } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SidebarTab } from "@/components/app-sidebar";

interface MobileNavProps {
  tab: SidebarTab;
  onNavigate: (tab: SidebarTab) => void;
  /** Takedowns + part-sold listings — the one urgent count (#5). */
  urgentCount: number;
}

/**
 * Bottom tab bar for phones — the tabs stay in thumb reach.
 * Hidden on desktop, where the sidebar is the navigation.
 */
export function MobileNav({ tab, onNavigate, urgentCount }: MobileNavProps) {
  const items: { id: SidebarTab; label: string; icon: typeof Home; badge?: number | null }[] = [
    { id: "dashboard", label: "Home", icon: Home, badge: urgentCount > 0 ? urgentCount : null },
    { id: "shoot", label: "Shoot", icon: Camera },
    { id: "stock", label: "Stock", icon: Package },
  ];

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden"
    >
      <div className="grid grid-cols-3 pb-[env(safe-area-inset-bottom)]">
        {items.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
              className={cn(
                "relative flex min-h-16 flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
                active ? "text-brand" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <item.icon className="size-5" />
              <span>{item.label}</span>
              {item.badge !== null && item.badge !== undefined && (
                <span className="absolute top-1.5 right-[calc(50%-1.4rem)] flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-brand-foreground tabular-nums">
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
