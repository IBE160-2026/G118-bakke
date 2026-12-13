"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginForm } from "@/modules/identity/components/LoginForm";
import { HOME_PATH, useMe } from "@/modules/identity/hooks";

// Screens 01/18. A visitor who is already signed in goes straight to Oversikt.
export default function LoginPage() {
  const me = useMe();
  const router = useRouter();
  useEffect(() => {
    if (me.isSuccess) router.replace(HOME_PATH);
  }, [me.isSuccess, router]);

  if (me.isPending || me.isSuccess) return null;
  return <LoginForm />;
}
