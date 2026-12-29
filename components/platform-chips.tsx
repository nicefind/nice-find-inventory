"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PLATFORM_NAMES, type PlatformName } from "@/lib/types";

/** The one platform picker app-wide (sell panel, sale sheets, Shoot
 *  Review/Publish). Optional status dot per platform — colour is never
 *  the only signal: the status rides in the accessible label too. */
export function PlatformChips(props: {
  value: PlatformName;
  onChange: (p: PlatformName) => void;
  order?: PlatformName[];
  status?: Partial<Record<PlatformName, string>>;
  ariaLabel?: string;
}) {
  const order = props.order ?? PLATFORM_NAMES;
  return (
    <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label={props.ariaLabel ?? "Platform"}>
      {order.map((p) => {
        const status = props.status?.[p];
        return (
          <Button
            key={p}
            type="button"
            variant={props.value === p ? "default" : "outline"}
            className="min-h-11 min-w-0 rounded-full whitespace-normal"
            aria-pressed={props.value === p}
            aria-label={status ? `${p} — ${status}` : p}
            onClick={() => props.onChange(p)}
          >
            {status && (
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  status === "Listed" || status === "listed" || status === "published"
                    ? "bg-emerald-500"
                    : status === "Sold"
                      ? "bg-brand"
                      : "bg-muted-foreground/40",
                )}
              />
            )}
            {p}
          </Button>
        );
      })}
    </div>
  );
}
