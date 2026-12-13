"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ApiError, LOGIN_PATH } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { useMe } from "../hooks";

/**
 * Renders the signed-in screens only once `/api/auth/me` answers. No session (401) goes to
 * /logg-inn; any other failure shows a retry instead of a blank page.
 */
export function SessionGuard({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const unauthorized = me.error instanceof ApiError && me.error.status === 401;

  useEffect(() => {
    if (unauthorized) router.replace(LOGIN_PATH);
  }, [unauthorized, router]);

  // Keep the screen once we know the user: a failed background refetch must not unmount it.
  if (me.data && !unauthorized) return <>{children}</>;
  if (me.isError && !unauthorized) {
    const code = me.error instanceof ApiError ? me.error.code : "network_error";
    return (
      <FormBlock className="pt-12">
        <Banner kind="error" title={errorMessage(code)}>
          <SecondaryButton type="button" size="small" icon="retry" onClick={() => void me.refetch()}>
            Prøv igjen
          </SecondaryButton>
        </Banner>
      </FormBlock>
    );
  }
  return null;
}
