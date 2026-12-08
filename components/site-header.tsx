"use client";

import { Plus } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

interface SiteHeaderProps {
  title: string;
  description: string;
  onAdd: () => void;
}

/** dashboard-01 SiteHeader pattern: collapse trigger, current view, actions. */
export function SiteHeader({ title, description, onAdd }: SiteHeaderProps) {
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 lg:px-6">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
      <div className="min-w-0">
        <h1 className="truncate text-base font-semibold tracking-tight">{title}</h1>
        <p className="hidden truncate text-xs text-muted-foreground sm:block">{description}</p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <ThemeToggle />
        <Button onClick={onAdd} size="sm" className="h-9">
          <Plus /> Add item
        </Button>
      </div>
    </header>
  );
}
