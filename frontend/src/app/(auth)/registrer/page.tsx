"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { RegisterForm } from "@/modules/identity/components/RegisterForm";
import { HOME_PATH, useMe } from "@/modules/identity/hooks";

// Create an account (Story 1.6). A visitor who is already signed in goes to the app, as on /logg-inn.
export default function RegisterPage() {
  const me = useMe();
  const router = useRouter();
  useEffect(() => {
    if (me.isSuccess) router.replace(HOME_PATH);
  }, [me.isSuccess, router]);

  if (me.isPending || me.isSuccess) return null;
  return <RegisterForm />;
}
