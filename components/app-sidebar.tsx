"use client";

import { Camera, Clock, Home, Images, Lock, Package, Tag } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Progress } from "@/components/ui/progress";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { aud } from "@/lib/types";

export type SidebarTab = "dashboard" | "stock" | "photos" | "shoot";

export type QueueChip = "needs-photo" | "to-list" | "stale";

interface AppSidebarProps {
  tab: SidebarTab;
  onNavigate: (tab: SidebarTab) => void;
  onQueue: (chip: QueueChip) => void;
  /** Unused photos in the library. */
  photoCount: number;
  needsPhoto: number;
  toList: number;
  staleCount: number;
  totalSold: number;
  goalPct: number;
}

const NAV: { id: SidebarTab; label: string; icon: typeof Home; badge?: (p: AppSidebarProps) => number | null }[] = [
  { id: "dashboard", label: "Home", icon: Home },
  { id: "shoot", label: "Shoot", icon: Camera },
  { id: "stock", label: "Stock", icon: Package },
];

const LIBRARY_NAV: { id: SidebarTab; label: string; icon: typeof Home; badge?: (p: AppSidebarProps) => number | null }[] = [
  {
    id: "photos",
    label: "Photos",
    icon: Images,
    badge: (p) => (p.photoCount > 0 ? p.photoCount : null),
  },
];

const QUEUES: { id: QueueChip; label: string; icon: typeof Camera; count: (p: AppSidebarProps) => number; alert?: (p: AppSidebarProps) => boolean }[] = [
  { id: "needs-photo", label: "Needs photo", icon: Camera, count: (p) => p.needsPhoto },
  { id: "to-list", label: "Ready to list", icon: Tag, count: (p) => p.toList },
  {
    id: "stale",
    label: "Stale (30+ days)",
    icon: Clock,
    count: (p) => p.staleCount,
    alert: (p) => p.staleCount > 0,
  },
];

export function AppSidebar(props: AppSidebarProps) {
  const { tab, onNavigate, onQueue } = props;
  const { setOpenMobile } = useSidebar();

  function go(next: SidebarTab) {
    onNavigate(next);
    setOpenMobile(false);
  }

  function queue(chip: QueueChip) {
    onQueue(chip);
    setOpenMobile(false);
  }

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              isActive={tab === "dashboard"}
              onClick={() => go("dashboard")}
              tooltip="nice find — Home"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/nice-find-logo.jpg"
                alt="Nice Find logo"
                className="size-8 shrink-0 rounded-full object-cover"
              />
              <span className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-semibold">nice find</span>
                <span className="truncate text-xs text-muted-foreground">Vintage collectables · Adelaide</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workbench</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => {
                const badge = item.badge?.(props);
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      isActive={tab === item.id}
                      onClick={() => go(item.id)}
                      tooltip={item.label}
                    >
                      <item.icon />
                      <span>{item.label}</span>
                      {badge !== null && badge !== undefined && (
                        <SidebarMenuBadge>{badge}</SidebarMenuBadge>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Next up</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {QUEUES.map((item) => (
                <SidebarMenuItem key={item.id}>
                  <SidebarMenuButton onClick={() => queue(item.id)} tooltip={item.label}>
                    <item.icon />
                    <span>{item.label}</span>
                    <SidebarMenuBadge
                      className={
                        item.alert?.(props)
                          ? "bg-brand text-brand-foreground"
                          : undefined
                      }
                    >
                      {item.count(props)}
                    </SidebarMenuBadge>
                  </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Library</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {LIBRARY_NAV.map((item) => {
                const badge = item.badge?.(props);
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      isActive={tab === item.id}
                      onClick={() => go(item.id)}
                      tooltip={item.label}
                    >
                      <item.icon />
                      <span>{item.label}</span>
                      {badge !== null && badge !== undefined && (
                        <SidebarMenuBadge>{badge}</SidebarMenuBadge>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className="grid gap-2 rounded-xl border bg-sidebar-accent/50 p-4 group-data-[collapsible=icon]:hidden">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium">Sold towards $50,000</span>
            <span className="font-semibold tabular-nums">{props.goalPct.toFixed(0)}%</span>
          </div>
          <Progress value={props.goalPct} className="h-1.5" aria-label={`${props.goalPct.toFixed(1)}% of goal`} />
          <span className="text-xs text-muted-foreground tabular-nums">
            {aud(props.totalSold)} sold
          </span>
        </div>
        <div className="flex items-center gap-2 group-data-[collapsible=icon]:flex-col">
          <ThemeToggle />
          <a
            href="/api/logout"
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-transparent px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground group-data-[collapsible=icon]:hidden"
          >
            <Lock className="size-4" /> Lock app
          </a>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
