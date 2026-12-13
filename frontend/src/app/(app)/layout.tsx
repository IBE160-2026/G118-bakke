import type { ReactNode } from "react";
import { AppShell } from "@/components/ui/layout";
import { SessionGuard } from "@/modules/identity/components/SessionGuard";

// Signed-in screens: one column with the fixed tab bar (hidden on /barn/ny), only with a session.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGuard>
      <AppShell>{children}</AppShell>
    </SessionGuard>
  );
}
