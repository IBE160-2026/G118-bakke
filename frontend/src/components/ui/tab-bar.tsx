"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Pictogram, type PictogramName } from "@/components/pictograms";
import { cn } from "@/lib/utils";

export const TABS: readonly { href: string; label: string; icon: PictogramName }[] = [
  { href: "/oversikt", label: "Oversikt", icon: "overview" },
  { href: "/sovn", label: "Søvn", icon: "moon" },
  { href: "/mat", label: "Mat", icon: "spoon" },
  { href: "/bleier", label: "Bleie", icon: "diaper" },
  { href: "/profil", label: "Profil", icon: "profile" },
];

/**
 * The tab that owns a path: `/sovn/ny` belongs to Søvn, `/bleier/ny` to Bleie,
 * `/oversikt/2026-12-11` to Oversikt.
 */
export function activeTab(pathname: string | null): string | null {
  if (!pathname) return null;
  return TABS.find((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))?.href ?? null;
}

/** Paths in `(app)` that show no tab bar (UX-DR5). `(auth)` pages never render one. */
export function hidesTabBar(pathname: string | null): boolean {
  return pathname === "/barn/ny" || (pathname?.startsWith("/barn/ny/") ?? false);
}

/**
 * White 70 px tab bar fixed at the bottom with a hairline top edge (UX-DR5). It spans the
 * viewport; its five items (Oversikt, Søvn, Mat, Bleie, Profil; Story 7.3) are centred within
 * 640 px (UX-GAP3). At 360 px each item is 72 px wide, room for the 60 px pill and "Oversikt"
 * on one line. Inactive items are Dusk Violet; the active item is navy with a 600 label on a
 * 60×32 Quiet Lilac pill.
 */
export function TabBar() {
  const active = activeTab(usePathname());
  return (
    <nav
      aria-label="Hovedmeny"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-(color:--tab-bar-background-color) pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid h-(--tab-bar-height) w-full max-w-160 grid-cols-5">
        {TABS.map((tab) => {
          const on = tab.href === active;
          return (
            <li key={tab.href} className="flex">
              <Link
                href={tab.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-card text-caption",
                  on ? "font-semibold text-(color:--tab-item-active-text-color)" : "text-(color:--tab-bar-text-color)",
                )}
              >
                <span
                  className={cn(
                    "flex h-(--tab-item-active-height) w-(--tab-item-active-width) items-center justify-center rounded-(--tab-item-active-rounded)",
                    on && "bg-(color:--tab-item-active-background-color)",
                  )}
                >
                  <Pictogram name={tab.icon} size={24} />
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
