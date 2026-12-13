import type { ReactNode } from "react";
import { AppShell } from "@/components/ui/layout";
import { ActiveChildGuard } from "@/modules/children/components/ActiveChildGuard";
import { SessionGuard } from "@/modules/identity/components/SessionGuard";

// Signed-in screens: one column with the fixed tab bar (hidden on /barn/ny), only with a
// session, and only once the active child is known (no child -> /barn/ny).
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGuard>
      <ActiveChildGuard>
        <AppShell>{children}</AppShell>
      </ActiveChildGuard>
    </SessionGuard>
  );
}
