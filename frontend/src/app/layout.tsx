import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/lexend";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Barneloggen",
  description: "Søvn, måltider og bleier, logget på sekunder.",
};

// Light mode only (DESIGN.md).
export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "light" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="nb">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
