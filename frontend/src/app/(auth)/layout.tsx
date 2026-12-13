import type { ReactNode } from "react";
import { AuthShell } from "@/components/ui/layout";

// Signed-out screens (logg-inn): the same column, no tab bar.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}
