"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { TabBar, hidesTabBar } from "./tab-bar";

type SlotProps = { children: ReactNode; className?: string };

/**
 * The single column on the lilac ground (UX-DR4, UX-GAP3): full width on a phone,
 * centred at up to 640 px from a 640 px viewport.
 */
export function Column({ children, className, withTabBar = false }: SlotProps & { withTabBar?: boolean }) {
  return (
    <main
      data-slot="column"
      className={cn(
        "mx-auto flex w-full max-w-160 min-w-0 flex-col pb-inset",
        // Room for the fixed tab bar and the home indicator.
        withTabBar && "pb-[calc(var(--tab-bar-height)+env(safe-area-inset-bottom)+var(--spacing-inset))]",
        className,
      )}
    >
      {children}
    </main>
  );
}

/**
 * Form content (fields, chips, primary and secondary buttons, banners, the add row): 16 px
 * gutters, and from a wide viewport a centred block of up to 480 px, so controls keep their
 * mobile proportions.
 */
export function FormBlock({ children, className }: SlotProps) {
  return (
    <div data-slot="form-block" className={cn("mx-auto flex w-full max-w-[calc(480px+2*var(--spacing-gutter))] flex-col gap-stack px-gutter", className)}>
      {children}
    </div>
  );
}

/**
 * Full-width slot: spans the whole column (up to 640 px) with no gutter, for the day band
 * and the week rows. Content inside sets its own inset.
 */
export function FullWidth({ children, className }: SlotProps) {
  return <div className={cn("w-full min-w-0", className)}>{children}</div>;
}

/** `(app)` shell: the column plus the fixed tab bar, except on paths that hide it (`/barn/ny`). */
export function AppShell({ children }: { children: ReactNode }) {
  const showTabBar = !hidesTabBar(usePathname());
  return (
    <>
      <Column withTabBar={showTabBar}>{children}</Column>
      {showTabBar ? <TabBar /> : null}
    </>
  );
}

/** `(auth)` shell: the same column, never a tab bar. */
export function AuthShell({ children }: { children: ReactNode }) {
  return <Column>{children}</Column>;
}
