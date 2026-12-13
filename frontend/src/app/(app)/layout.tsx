import type { ReactNode } from "react";
import { AppShell } from "@/components/ui/layout";

// Signed-in screens: one column with the fixed tab bar (hidden on /barn/ny).
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
