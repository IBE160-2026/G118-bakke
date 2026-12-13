"use client";

import { Banner } from "@/components/ui/banner";
import { TextLink } from "@/components/ui/button";
import { FormBlock } from "@/components/ui/layout";
import { ScreenHeader } from "@/components/ui/screen-header";
import { ApiError } from "@/lib/api/client";
import { errorMessage } from "@/lib/errors";
import { useLogout, useMe } from "@/modules/identity/hooks";

// Placeholder until Story 1.5 builds Profil; sign-out lives here already.
export default function ProfilePage() {
  const me = useMe();
  const signOut = useLogout();
  const who = me.data ? (me.data.is_demo ? "Demo-konto med fiktive data" : me.data.email) : undefined;
  return (
    <>
      <ScreenHeader title="Profil" subline={who} />
      <FormBlock className="items-start">
        {signOut.error ? (
          <Banner kind="error" title={errorMessage(signOut.error instanceof ApiError ? signOut.error.code : "network_error")} />
        ) : null}
        <TextLink type="button" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
          Logg ut
        </TextLink>
      </FormBlock>
    </>
  );
}
