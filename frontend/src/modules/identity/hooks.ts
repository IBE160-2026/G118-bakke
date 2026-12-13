"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { HOME_PATH, LOGIN_PATH } from "@/lib/routes";
import { demoLogin, getMe, login, logout, type LoginRequest, type Me } from "./api";

export const ME_KEY = ["auth", "me"] as const;
export { HOME_PATH };

/** The signed-in user. A 401 is an answer ("not signed in"), so it is never retried. */
export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: getMe, retry: false, staleTime: 60_000 });
}

function useSignedIn() {
  const client = useQueryClient();
  const router = useRouter();
  return (me: Me) => {
    // A new identity: drop everything cached for the previous one, then seed `me`.
    client.clear();
    client.setQueryData(ME_KEY, me);
    router.replace(HOME_PATH);
  };
}

export function useLogin() {
  const onSuccess = useSignedIn();
  return useMutation({ mutationFn: (body: LoginRequest) => login(body), onSuccess });
}

export function useDemoLogin() {
  const onSuccess = useSignedIn();
  return useMutation({ mutationFn: demoLogin, onSuccess });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: logout,
    // Only once the server has cleared the cookie; on failure the caller shows the error and
    // the user stays signed in where they are.
    onSuccess: () => {
      client.clear();
      // A full navigation, so no signed-in screen stays in memory.
      window.location.assign(LOGIN_PATH);
    },
  });
}
