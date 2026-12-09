"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";

import { Brand } from "@/components/brand";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { allNavItems, dashboardItem, navGroups, type NavGroup, type NavItem } from "./nav-config";
import { useOpsSignals } from "./use-ops-signals";

function matchesPath(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The single active route for the current path: the LONGEST matching href.
 * A section-index route like /finance is a prefix of its children, so without
 * this the parent would light up on every child page.
 */
export function resolveActiveHref(pathname: string): string | null {
  let best: string | null = null;
  for (const item of allNavItems) {
    if (matchesPath(pathname, item.href) && (best === null || item.href.length > best.length)) best = item.href;
  }
  return best;
}

type Counts = ReturnType<typeof useOpsSignals>["counts"];

function NavLink({ item, counts, onNavigate }: { item: NavItem; counts: Counts; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = item.href === resolveActiveHref(pathname);
  const Icon = item.icon;
  const count = item.count ? counts[item.count] : 0;

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13.5px] transition-colors",
        active
          ? "bg-white/[0.16] font-medium text-white"
          : "text-white/80 hover:bg-sidebar-accent hover:text-white",
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", active ? "text-white" : "text-white/65 group-hover:text-white")} />
      <span className="truncate">{item.title}</span>
      {count > 0 && (
        <span
          className={cn(
            "ml-auto min-w-5 rounded-full px-1.5 py-px text-center text-[11px] font-semibold tabular-nums",
            item.urgent ? "bg-[#ffdad6] text-[#93000a]" : "bg-white/15 text-white",
          )}
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

function NavGroupSection({ group, counts, onNavigate }: { group: NavGroup; counts: Counts; onNavigate?: () => void }) {
  const [open, setOpen] = React.useState(true);
  return (
    <div className="pt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group flex w-full items-center px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-white/55 hover:text-white"
      >
        {group.label}
        <ChevronDown className={cn("ml-auto h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100", !open && "-rotate-90 opacity-100")} />
      </button>
      {open && (
        <div className="space-y-px">
          {group.items.map((item) => (
            <NavLink key={item.href} item={item} counts={counts} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </div>
  );
}

/** The navigation body, shared by the desktop sidebar and the mobile sheet. */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { counts } = useOpsSignals();
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center px-5">
        <Link href="/dashboard" onClick={onNavigate}>
          <Brand inverted />
        </Link>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <nav className="px-3 pb-6">
          <NavLink item={dashboardItem} counts={counts} onNavigate={onNavigate} />
          {navGroups.map((group) => (
            <NavGroupSection key={group.label} group={group} counts={counts} onNavigate={onNavigate} />
          ))}
        </nav>
      </ScrollArea>
      <div className="border-t border-sidebar-border px-5 py-3 text-[11px] text-white/60">
        Live from the Operations Sheet
      </div>
    </div>
  );
}
