"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Banner } from "@/components/ui/banner";
import { SecondaryButton } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { HOME_PATH, NEW_CHILD_PATH } from "@/lib/routes";
import { useActiveChild } from "../hooks";

/** Where the guard sends this path, or null to stay. */
export function childRedirect(pathname: string | null, hasChild: boolean): string | null {
  const onNewChild = pathname === NEW_CHILD_PATH;
  if (!hasChild) return onNewChild ? null : NEW_CHILD_PATH;
  // One child in the Tier 1 UI: with a child, /barn/ny is done.
  return onNewChild ? HOME_PATH : null;
}

/**
 * Inside the signed-in shell: an account with no child goes to /barn/ny (AD-5), and every
 * other screen renders only once the active child is known.
 */
export function ActiveChildGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data, child, isError, error, refetch } = useActiveChild();
  const target = data ? childRedirect(pathname, Boolean(child)) : null;

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  // Keep the screen once the children are known: a failed background refetch must not unmount it.
  if (data) return target ? null : <>{children}</>;
  // A 401 already sends the browser to /logg-inn (apiFetch).
  if (isError && !(error instanceof ApiError && error.status === 401)) {
    const code = error instanceof ApiError ? error.code : "network_error";
    return (
      <FormBlock className="pt-12">
        <Banner kind="error" title={errorMessage(code)}>
          <SecondaryButton type="button" size="small" icon="retry" onClick={() => void refetch()}>
            Prøv igjen
          </SecondaryButton>
        </Banner>
      </FormBlock>
    );
  }
  return null;
}
