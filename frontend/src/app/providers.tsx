"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api/client";

// All API reads and writes go through TanStack Query on the client (AD-2).
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
        defaultOptions: {
          queries: {
            // Retry once on network/server trouble; a 4xx will not change on retry.
            retry: (failures, error) =>
              failures < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
          },
        },
      }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
